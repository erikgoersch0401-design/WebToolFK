/**
 * FitnessKind "Mein Fitnessstudio" – Zentrale Marken- & Unternehmensdaten (FKBrandHub)
 * - Aufgabe 7: Eine Quelle der Wahrheit fuer Marke, Unternehmensname + Rechtsform (Langname),
 *   Kurzbezeichnung (App-Kopf, Chat, Absender), unendlich viele Banner/GIFs/Fotos (Galerie mit
 *   Reihenfolge, Hauptbild, Vorschau wie in App/WebApp/Webseite, Ersetzen, Loeschen),
 *   grundlegende Daten (Adresse, Kontakt, Oeffnungszeiten, Social-Media, Briefkopf-Verweis).
 * - Aenderungen nur Admins, protokolliert in brand_audit_log, live in allen Oberflaechen.
 * - Ueberschreibt niemals Community-Fotos normaler Nutzer (separater Pfad brand_media/).
 * - 0 UI-Emojis, Zahlen/Stand Europe/Berlin, Fehler sichtbar.
 */
(function (global) {
  "use strict";

  const LEGAL_FORMS = [
    { value: "", label: "Keine / nicht angegeben" },
    { value: "UG (haftungsbeschraenkt)", label: "UG (haftungsbeschraenkt)" },
    { value: "GmbH", label: "GmbH" },
    { value: "AG", label: "AG" },
    { value: "e.K.", label: "e.K." },
    { value: "GbR", label: "GbR" },
    { value: "GmbH & Co. KG", label: "GmbH & Co. KG" },
    { value: "Einzelunternehmen", label: "Einzelunternehmen" },
    { value: "sonstige", label: "Sonstige (frei ergaenzen)" }
  ];

  const state = {
    profile: {
      companyName: "FitnessKind",
      legalForm: "",
      legalFormCustom: "",
      fullLegalName: "FitnessKind",
      shortName: "FitnessKind",
      address: "",
      phone: "",
      email: "",
      website: "",
      openingHours: "",
      socialInstagram: "",
      socialTiktok: "",
      socialFacebook: "",
      socialYoutube: "",
      syncToBriefkopf: true,
      mediaItems: [],
      primaryMediaId: ""
    },
    meta: { source: "Cloud (admin_config/brand_profile)", syncedAt: 0, error: "" },
    audits: [],
    auditsMeta: { source: "Cloud (brand_audit_log)", syncedAt: 0, error: "" },
    unsubs: [],
    activeContainer: null,
    activeCtx: null
  };

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBerlinDateTime(ts) {
    if (!ts) return "Noch nicht geladen";
    try {
      const d = new Date(Number(ts));
      if (isNaN(d.getTime())) return "Noch nicht geladen";
      return d.toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr";
    } catch (_) {
      return "Noch nicht geladen";
    }
  }

  function isAdminUser(ctx) {
    const cu = ctx && ctx.currentUser;
    if (!cu) return false;
    return cu.role !== "staff" || !!(cu.permissions && cu.permissions.admin);
  }

  function getBrandDisplay() {
    const p = state.profile || {};
    const lf = p.legalForm === "sonstige" ? (p.legalFormCustom || "") : (p.legalForm || "");
    const fullLegalName = p.fullLegalName || [p.companyName, lf].filter(Boolean).join(" ").trim() || "FitnessKind";
    const shortName = p.shortName || p.companyName || "FitnessKind";
    const media = Array.isArray(p.mediaItems) ? p.mediaItems : [];
    const primary = media.find(m => m.id === p.primaryMediaId) || media[0] || null;
    const logo = media.find(m => m.type === "logo") || primary;
    return {
      companyName: p.companyName || "",
      legalForm: lf,
      fullLegalName,
      shortName,
      primaryUrl: primary ? primary.url : "",
      primaryLogoUrl: logo ? logo.url : "",
      mediaCount: media.length,
      syncedAt: state.meta.syncedAt,
      source: state.meta.source
    };
  }

  function applyLiveBrandToUi() {
    const bd = getBrandDisplay();
    document.querySelectorAll("[data-brand-short-name]").forEach(el => { el.textContent = bd.shortName; });
    document.querySelectorAll("[data-brand-legal-name]").forEach(el => { el.textContent = bd.fullLegalName; });
  }

  function startListeners() {
    if (state.unsubs.length || !global.FKCloud || typeof global.FKCloud.init !== "function" || !global.FKCloud.init()) return;
    if (typeof global.FKCloud.subscribeBrandProfile === "function") {
      state.unsubs.push(global.FKCloud.subscribeBrandProfile(
        (doc, meta) => {
          if (doc && Object.keys(doc).length) {
            state.profile = Object.assign({}, state.profile, doc, {
              mediaItems: Array.isArray(doc.mediaItems) ? doc.mediaItems : []
            });
          }
          state.meta = { source: (meta && meta.source) || "Cloud (admin_config/brand_profile)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          applyLiveBrandToUi();
          rerenderIfActive();
        },
        err => {
          state.meta = { source: "Cloud (admin_config/brand_profile)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
    if (typeof global.FKCloud.subscribeBrandAuditLogs === "function") {
      state.unsubs.push(global.FKCloud.subscribeBrandAuditLogs(
        (list, meta) => {
          state.audits = Array.isArray(list) ? list : [];
          state.auditsMeta = { source: (meta && meta.source) || "Cloud (brand_audit_log)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.auditsMeta = { source: "Cloud (brand_audit_log)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
  }

  function rerenderIfActive() {
    if (!state.activeContainer || !state.activeContainer.isConnected) return;
    renderBrandHubView(state.activeContainer, state.activeCtx);
  }

  function renderBrandHubView(container, ctx) {
    if (!container) return;
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    startListeners();

    const p = state.profile || {};
    const bd = getBrandDisplay();
    const canEdit = isAdminUser(ctx);
    const media = (Array.isArray(p.mediaItems) ? p.mediaItems : []).slice().sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    const primary = media.find(m => m.id === p.primaryMediaId) || media[0] || null;
    const syncLbl = `Quelle: ${state.meta.source} · Stand: ${formatBerlinDateTime(state.meta.syncedAt)}`;

    container.innerHTML = `
      <div class="webseite-view um-view" style="max-width:1120px;margin:0 auto;">
        <div class="ac-hero-head">
          <div>
            <h2>Mein Fitnessstudio</h2>
            <p class="webseite-subtitle">Zentrale Quelle der Wahrheit fuer Marke, Unternehmensdaten &amp; Medien — automatisch live genutzt in WebTool, WebApp, Android, Windows, Briefkopf, Rechnungen, Vertraegen, System-Mails und Chat. ${esc(syncLbl)}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkBrOpenBriefkopfBtn">Briefkopf (PDF) oeffnen</button>
          </div>
        </div>

        ${state.meta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (brand_profile): ${esc(state.meta.error)}</div>` : ""}
        ${!canEdit ? `<div class="ac-warn-banner">Hinweis: Nur Admins koennen Aenderungen an „Mein Fitnessstudio“ speichern (Leseansicht).</div>` : ""}

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-bottom:16px;">
          <div class="home-dash-panel" style="margin:0;">
            <h3 style="margin-top:0;">1. Unternehmensname, Rechtsform &amp; Kurzbezeichnung</h3>
            <div class="wb-field" style="margin-bottom:8px;">
              <label>Unternehmensname (ohne Rechtsform, z. B. Fitnessstudio XYZ)</label>
              <input type="text" id="fkBrCompany" value="${esc(p.companyName || "")}" placeholder="z. B. Fitnessstudio XYZ" ${!canEdit ? "disabled" : ""}>
            </div>
            <div class="um-grid-3" style="margin-bottom:8px;">
              <div class="wb-field">
                <label>Rechtsform</label>
                <select id="fkBrLegalForm" ${!canEdit ? "disabled" : ""}>
                  ${LEGAL_FORMS.map(lf => `<option value="${esc(lf.value)}" ${p.legalForm === lf.value ? "selected" : ""}>${esc(lf.label)}</option>`).join("")}
                </select>
              </div>
              <div class="wb-field">
                <label>Rechtsform frei (bei Sonstige)</label>
                <input type="text" id="fkBrLegalCustom" value="${esc(p.legalFormCustom || "")}" placeholder="z. B. KG / OHG / e.V." ${!canEdit ? "disabled" : ""}>
              </div>
              <div class="wb-field">
                <label>Kurzbezeichnung (App-Kopf, Chat, Absender)</label>
                <input type="text" id="fkBrShort" value="${esc(p.shortName || "")}" placeholder="z. B. Fitnessstudio" ${!canEdit ? "disabled" : ""}>
              </div>
            </div>
            <div style="padding:10px 12px;border-radius:10px;border:1px solid #d1d5db;background:#f9fafb;font-size:12.5px;margin-bottom:10px;">
              <div><strong>Langname (Briefkopf, Rechnungen, Vertraege, Impressum):</strong> <span id="fkBrLiveLong">${esc(bd.fullLegalName)}</span></div>
              <div style="margin-top:4px;"><strong>Kurzbezeichnung (App-Kopf, Chat, Absender-Anzeige):</strong> <span id="fkBrLiveShort">${esc(bd.shortName)}</span></div>
            </div>

            <h3 style="margin:12px 0 8px;">2. Grundlegende Daten &amp; Briefkopf-Verweis</h3>
            <div class="wb-field" style="margin-bottom:8px;"><label>Haupt-Adresse (Sitz / Zentrale)</label><input type="text" id="fkBrAddr" value="${esc(p.address || "")}" placeholder="Strasse, Hausnr., PLZ Stadt" ${!canEdit ? "disabled" : ""}></div>
            <div class="um-grid-3" style="margin-bottom:8px;">
              <div class="wb-field"><label>Telefon</label><input type="text" id="fkBrPhone" value="${esc(p.phone || "")}" placeholder="+49 ..." ${!canEdit ? "disabled" : ""}></div>
              <div class="wb-field"><label>Kontakt-E-Mail</label><input type="email" id="fkBrEmail" value="${esc(p.email || "")}" placeholder="info@..." ${!canEdit ? "disabled" : ""}></div>
              <div class="wb-field"><label>Website</label><input type="url" id="fkBrWeb" value="${esc(p.website || "")}" placeholder="https://..." ${!canEdit ? "disabled" : ""}></div>
            </div>
            <div class="wb-field" style="margin-bottom:8px;"><label>Allgemeine Oeffnungszeiten (falls nicht pro Studio abweichend)</label><input type="text" id="fkBrHours" value="${esc(p.openingHours || "")}" placeholder="z. B. Mo-So 06:00 - 23:00" ${!canEdit ? "disabled" : ""}></div>
            <div class="um-grid-3" style="margin-bottom:8px;">
              <div class="wb-field"><label>Instagram</label><input type="text" id="fkBrIg" value="${esc(p.socialInstagram || "")}" placeholder="@name" ${!canEdit ? "disabled" : ""}></div>
              <div class="wb-field"><label>TikTok</label><input type="text" id="fkBrTt" value="${esc(p.socialTiktok || "")}" placeholder="@name" ${!canEdit ? "disabled" : ""}></div>
              <div class="wb-field"><label>Facebook / YouTube</label><input type="text" id="fkBrFb" value="${esc(p.socialFacebook || "")}" placeholder="Name / Kanal" ${!canEdit ? "disabled" : ""}></div>
            </div>
            <label class="wb-check-row" style="margin:6px 0 10px;">
              <input type="checkbox" id="fkBrSyncBriefkopf" ${p.syncToBriefkopf !== false ? "checked" : ""} ${!canEdit ? "disabled" : ""}>
              <span>Langname &amp; Kontaktdaten automatisch mit Briefkopf (PDF) synchron halten (keine Doppelpflege)</span>
            </label>
            ${canEdit ? `<button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBrSaveBtn">Mein Fitnessstudio in Cloud speichern</button>` : ""}
            <div id="fkBrFeedback" style="margin-top:8px;font-size:12.5px;color:#15803d;"></div>
          </div>

          <div class="home-dash-panel" style="margin:0;">
            <h3 style="margin-top:0;">Live-Vorschau (App, WebApp &amp; Briefkopf)</h3>
            <div style="border:1px solid #d1d5db;border-radius:12px;overflow:hidden;margin-bottom:12px;">
              <div style="background:#111827;color:#fff;padding:10px 14px;display:flex;align-items:center;gap:10px;">
                ${primary ? `<img src="${esc(primary.url)}" alt="Hauptbild" style="width:28px;height:28px;object-fit:cover;border-radius:6px;">` : `<div style="width:28px;height:28px;border-radius:6px;background:#dc2626;"></div>`}
                <strong style="font-size:14px;">${esc(bd.shortName)}</strong>
                <span style="margin-left:auto;font-size:11px;opacity:.75;">App-Kopf / Chat / Absender</span>
              </div>
              <div style="padding:12px;background:#f9fafb;">
                ${primary ? `<img src="${esc(primary.url)}" alt="Banner Vorschau" style="width:100%;max-height:140px;object-fit:cover;border-radius:8px;border:1px solid #e5e7eb;margin-bottom:8px;">` : `<div style="height:90px;border-radius:8px;border:1px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;margin-bottom:8px;">Noch kein Hauptbild gewaehlt</div>`}
                <div style="font-size:12px;color:#374151;"><strong>Briefkopf / Rechnung / Impressum:</strong> ${esc(bd.fullLegalName)}</div>
                <div style="font-size:11.5px;color:#6b7280;">${esc([p.address, p.phone, p.email].filter(Boolean).join(" · ") || "Kontaktdaten links pflegen")}</div>
              </div>
            </div>

            <h3 style="margin:0 0 8px;">3. Marken-Medien Galerie (unendlich viele Banner, GIFs, Logos &amp; Fotos · ${media.length})</h3>
            <p style="font-size:12px;color:#4b5563;margin:0 0 8px;">Speichert unter <code>brand_media/</code> in Firebase Storage (ueberschreibt niemals Community-Fotos normaler Nutzer).</p>
            ${canEdit ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
                <select id="fkBrMediaType" class="ext-filter-sel">
                  <option value="logo">Logo</option>
                  <option value="banner">Banner</option>
                  <option value="gif">GIF</option>
                  <option value="photo">Foto</option>
                </select>
                <input type="text" id="fkBrMediaTitle" placeholder="Titel / Beschreibung (optional)" style="flex:1;min-width:140px;">
                <input type="file" id="fkBrMediaFiles" accept="image/*" multiple style="max-width:210px;">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBrUploadBtn">Hochladen</button>
              </div>
            ` : ""}
            <div id="fkBrUploadStatus" style="font-size:12px;color:#374151;margin-bottom:8px;"></div>

            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:10px;max-height:360px;overflow-y:auto;">
              ${media.length ? media.map((m, idx) => {
                const isPrimary = primary && primary.id === m.id;
                return `
                  <div style="border:2px solid ${isPrimary ? "#dc2626" : "#e5e7eb"};border-radius:10px;padding:8px;background:#fff;">
                    <img src="${esc(m.url)}" alt="${esc(m.title || m.type)}" style="width:100%;height:96px;object-fit:cover;border-radius:6px;display:block;margin-bottom:6px;">
                    <div style="font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.title || m.fileName || "Medium")}</div>
                    <div style="font-size:10.5px;color:#6b7280;margin-bottom:6px;">Typ: ${esc(String(m.type || "photo").toUpperCase())}${isPrimary ? " · Hauptbild" : ""}</div>
                    ${canEdit ? `
                      <div style="display:flex;gap:4px;flex-wrap:wrap;">
                        <button type="button" class="um-act-btn" data-br-primary="${esc(m.id)}">Hauptbild</button>
                        ${idx > 0 ? `<button type="button" class="um-act-btn" data-br-move="${esc(m.id)}" data-br-dir="-1">Hoch</button>` : ""}
                        ${idx < media.length - 1 ? `<button type="button" class="um-act-btn" data-br-move="${esc(m.id)}" data-br-dir="1">Runter</button>` : ""}
                        <button type="button" class="um-act-btn is-danger" data-br-del="${esc(m.id)}">Loeschen</button>
                      </div>
                    ` : ""}
                  </div>`;
              }).join("") : `<div style="grid-column:1/-1;padding:18px;text-align:center;color:#6b7280;font-size:12.5px;border:1px dashed #d1d5db;border-radius:10px;">Noch keine Marken-Medien hochgeladen. Du kannst beliebig viele Logos, Banner, GIFs und Fotos hinzufuegen.</div>`}
            </div>
          </div>
        </div>

        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>Aenderungs-Protokoll (${state.audits.length})</h3>
            <span style="font-size:12px;color:#4b5563;">Quelle: ${esc(state.auditsMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.auditsMeta.syncedAt))}</span>
          </div>
          <div class="um-table-wrap">
            ${state.audits.length ? `
              <table class="data-table">
                <thead><tr><th>Zeitpunkt</th><th>Admin</th><th>Details</th></tr></thead>
                <tbody>
                  ${state.audits.slice(0, 20).map(a => `
                    <tr>
                      <td style="white-space:nowrap;font-size:12px;">${esc(formatBerlinDateTime(a.timestamp))}</td>
                      <td>${esc(a.actorName || "Admin")}</td>
                      <td style="font-size:12.5px;">${esc(a.details || "")}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Noch keine Aenderungen protokolliert.</p></div>`}
          </div>
        </div>
      </div>`;

    container.querySelector("#fkBrOpenBriefkopfBtn")?.addEventListener("click", () => {
      if (typeof global.selectPlatform === "function") global.selectPlatform("inhalte", "inhalte-briefkopf");
    });

    const updateLivePreviewLabels = () => {
      const comp = (container.querySelector("#fkBrCompany")?.value || "").trim();
      const lf = container.querySelector("#fkBrLegalForm")?.value || "";
      const lfc = (container.querySelector("#fkBrLegalCustom")?.value || "").trim();
      const effLf = lf === "sonstige" ? lfc : lf;
      const sh = (container.querySelector("#fkBrShort")?.value || "").trim() || comp || "FitnessKind";
      const lng = [comp, effLf].filter(Boolean).join(" ").trim() || comp || "FitnessKind";
      const longEl = container.querySelector("#fkBrLiveLong");
      const shortEl = container.querySelector("#fkBrLiveShort");
      if (longEl) longEl.textContent = lng;
      if (shortEl) shortEl.textContent = sh;
    };
    ["#fkBrCompany", "#fkBrLegalForm", "#fkBrLegalCustom", "#fkBrShort"].forEach(sel => {
      container.querySelector(sel)?.addEventListener("input", updateLivePreviewLabels);
      container.querySelector(sel)?.addEventListener("change", updateLivePreviewLabels);
    });

    const collectFormProfile = (overrideMedia, overridePrimary) => ({
      companyName: (container.querySelector("#fkBrCompany")?.value || "").trim(),
      legalForm: container.querySelector("#fkBrLegalForm")?.value || "",
      legalFormCustom: (container.querySelector("#fkBrLegalCustom")?.value || "").trim(),
      shortName: (container.querySelector("#fkBrShort")?.value || "").trim(),
      address: (container.querySelector("#fkBrAddr")?.value || "").trim(),
      phone: (container.querySelector("#fkBrPhone")?.value || "").trim(),
      email: (container.querySelector("#fkBrEmail")?.value || "").trim(),
      website: (container.querySelector("#fkBrWeb")?.value || "").trim(),
      openingHours: (container.querySelector("#fkBrHours")?.value || "").trim(),
      socialInstagram: (container.querySelector("#fkBrIg")?.value || "").trim(),
      socialTiktok: (container.querySelector("#fkBrTt")?.value || "").trim(),
      socialFacebook: (container.querySelector("#fkBrFb")?.value || "").trim(),
      syncToBriefkopf: !!container.querySelector("#fkBrSyncBriefkopf")?.checked,
      mediaItems: overrideMedia !== undefined ? overrideMedia : media,
      primaryMediaId: overridePrimary !== undefined ? overridePrimary : (p.primaryMediaId || "")
    });

    container.querySelector("#fkBrSaveBtn")?.addEventListener("click", async () => {
      const fb = container.querySelector("#fkBrFeedback");
      try {
        await global.FKCloud.saveBrandProfile(collectFormProfile(), ctx && ctx.currentUser);
        if (fb) { fb.style.color = "#15803d"; fb.textContent = "Mein Fitnessstudio erfolgreich in der Cloud gespeichert und live synchronisiert."; }
      } catch (err) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = String((err && err.message) || err); }
      }
    });

    container.querySelector("#fkBrUploadBtn")?.addEventListener("click", async () => {
      const inp = container.querySelector("#fkBrMediaFiles");
      const stEl = container.querySelector("#fkBrUploadStatus");
      const files = inp && inp.files ? Array.from(inp.files) : [];
      if (!files.length) {
        if (stEl) stEl.textContent = "Bitte mindestens eine Bild- oder GIF-Datei waehlen.";
        return;
      }
      const mType = container.querySelector("#fkBrMediaType")?.value || "photo";
      const title = (container.querySelector("#fkBrMediaTitle")?.value || "").trim();
      const nextMedia = media.slice();
      let nextPrimary = p.primaryMediaId || "";
      try {
        for (let i = 0; i < files.length; i++) {
          if (stEl) stEl.textContent = `Lade Datei ${i + 1} von ${files.length} hoch...`;
          const up = await global.FKCloud.uploadBrandMedia(files[i], mType);
          const item = {
            id: "bm_" + Date.now() + "_" + i,
            type: mType,
            title: title || files[i].name,
            fileName: up.fileName || files[i].name,
            url: up.url,
            storagePath: up.storagePath || "",
            order: nextMedia.length,
            createdAt: Date.now()
          };
          nextMedia.push(item);
          if (!nextPrimary) nextPrimary = item.id;
        }
        await global.FKCloud.saveBrandProfile(collectFormProfile(nextMedia, nextPrimary), ctx && ctx.currentUser);
        if (stEl) stEl.textContent = `${files.length} Datei(en) hochgeladen und in der Marken-Galerie gespeichert.`;
      } catch (err) {
        if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Upload fehlgeschlagen: " + String((err && err.message) || err); }
      }
    });

    container.querySelectorAll("[data-br-primary]").forEach(btn => {
      btn.onclick = () => global.FKCloud.saveBrandProfile(collectFormProfile(media, btn.getAttribute("data-br-primary")), ctx && ctx.currentUser);
    });
    container.querySelectorAll("[data-br-move]").forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-br-move");
        const dir = Number(btn.getAttribute("data-br-dir") || 0);
        const list = media.slice();
        const idx = list.findIndex(x => x.id === id);
        const swap = idx + dir;
        if (idx < 0 || swap < 0 || swap >= list.length) return;
        const tmp = list[idx];
        list[idx] = list[swap];
        list[swap] = tmp;
        list.forEach((it, i) => { it.order = i; });
        global.FKCloud.saveBrandProfile(collectFormProfile(list), ctx && ctx.currentUser);
      };
    });
    container.querySelectorAll("[data-br-del]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-br-del");
        const found = media.find(x => x.id === id);
        if (found && found.storagePath) await global.FKCloud.deleteBrandMedia(found.storagePath);
        const nextList = media.filter(x => x.id !== id).map((it, i) => Object.assign({}, it, { order: i }));
        const nextPrim = p.primaryMediaId === id ? (nextList[0] ? nextList[0].id : "") : (p.primaryMediaId || "");
        await global.FKCloud.saveBrandProfile(collectFormProfile(nextList, nextPrim), ctx && ctx.currentUser);
      };
    });
  }

  global.FKBrandHub = {
    LEGAL_FORMS,
    startListeners,
    renderBrandHubView,
    getBrandDisplay,
    applyLiveBrandToUi
  };
})(window);
