/**
 * FitnessKind Einheitliches Ticket Management, WhatsApp/Telegram Connection-Tool,
 * Einheitlicher Bot & Umfragen (FKTicketBotHub)
 * - Fasst E-Mail, Chat, WhatsApp, Telegram, Wiedervorlagen & Alle Tickets unter EINEM Reiter zusammen.
 * - Verwendet bestehende Logik (FKUserManagement.renderTickets, FKStudioExtensions.renderFollowUpsView,
 *   FKStudioExtensions.openFollowUpModal, FKUnifiedBot, FKCloud) wieder — keine Parallelsysteme.
 * - Popups feste Groesse (640x580 px, scrollbar), Zahlen mit Quelle & Zeitpunkt (Europe/Berlin),
 *   Listener-Fehler sichtbar, 0 UI-Emojis.
 */
(function (global) {
  "use strict";

  const state = {
    activeSub: "alle", // alle | email | chat | whatsapp | telegram | wiedervorlagen | verbindungen | bot | umfragen
    tickets: [],
    ticketsMeta: { source: "Cloud (support_tickets)", syncedAt: 0, error: "" },
    connections: {},
    connectionsMeta: { source: "Cloud (webtool_channel_connections)", syncedAt: 0, error: "" },
    botConfig: {},
    botConfigMeta: { source: "Cloud (webtool_config/unified_bot)", syncedAt: 0, error: "" },
    drafts: [],
    draftsMeta: { source: "Cloud (bot_approval_drafts)", syncedAt: 0, error: "" },
    surveys: [],
    surveysMeta: { source: "Cloud (bot_surveys)", syncedAt: 0, error: "" },
    filterStatus: "all",
    filterSearch: "",
    showArchived: false,
    connSubTab: "whatsapp",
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

  function getActor(ctx) {
    const cu = (ctx && ctx.currentUser) || {};
    const name = [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim()
      || cu.view_username || cu.save_username || "Mitarbeiter";
    return { staffUid: cu.uid || cu.docId || "", staffName: name, role: cu.role || "studio_admin" };
  }

  function startListeners() {
    if (state.unsubs.length || !global.FKCloud || typeof global.FKCloud.init !== "function" || !global.FKCloud.init()) return;

    if (typeof global.FKCloud.subscribeUnifiedTickets === "function") {
      state.unsubs.push(global.FKCloud.subscribeUnifiedTickets(
        (list, meta) => {
          state.tickets = Array.isArray(list) ? list : [];
          state.ticketsMeta = { source: (meta && meta.source) || "Cloud (support_tickets)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.ticketsMeta = { source: "Cloud (support_tickets)", syncedAt: Date.now(), error: String((err && err.message) || err || "Listener-Fehler") };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeChannelConnections === "function") {
      state.unsubs.push(global.FKCloud.subscribeChannelConnections(
        (map, meta) => {
          state.connections = map || {};
          state.connectionsMeta = { source: (meta && meta.source) || "Cloud (webtool_channel_connections)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.connectionsMeta = { source: "Cloud (webtool_channel_connections)", syncedAt: Date.now(), error: String((err && err.message) || err || "Listener-Fehler") };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeUnifiedBotConfig === "function") {
      state.unsubs.push(global.FKCloud.subscribeUnifiedBotConfig(
        (cfg, meta) => {
          state.botConfig = cfg || {};
          state.botConfigMeta = { source: (meta && meta.source) || "Cloud (webtool_config/unified_bot)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.botConfigMeta = { source: "Cloud (webtool_config/unified_bot)", syncedAt: Date.now(), error: String((err && err.message) || err || "Listener-Fehler") };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeBotDrafts === "function") {
      state.unsubs.push(global.FKCloud.subscribeBotDrafts(
        (list, meta) => {
          state.drafts = Array.isArray(list) ? list : [];
          state.draftsMeta = { source: (meta && meta.source) || "Cloud (bot_approval_drafts)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.draftsMeta = { source: "Cloud (bot_approval_drafts)", syncedAt: Date.now(), error: String((err && err.message) || err || "Listener-Fehler") };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeBotSurveys === "function") {
      state.unsubs.push(global.FKCloud.subscribeBotSurveys(
        (list, meta) => {
          state.surveys = Array.isArray(list) ? list : [];
          state.surveysMeta = { source: (meta && meta.source) || "Cloud (bot_surveys)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.surveysMeta = { source: "Cloud (bot_surveys)", syncedAt: Date.now(), error: String((err && err.message) || err || "Listener-Fehler") };
          rerenderIfActive();
        }
      ));
    }
  }

  function stopListeners() {
    state.unsubs.forEach(fn => { try { if (typeof fn === "function") fn(); } catch (_) {} });
    state.unsubs = [];
  }

  function rerenderIfActive() {
    if (!state.activeContainer || !state.activeContainer.isConnected) return;
    if (["email", "chat", "wiedervorlagen", "anruf", "systemmails", "rueckrufe"].includes(state.activeSub)) return; // eigene Sub-Views rendern selbst live
    renderTicketManagementView(state.activeContainer, state.activeCtx, state.activeSub);
  }

  function mediumLabel(med) {
    const m = String(med || "chat").toLowerCase();
    if (m === "email") return "E-Mail";
    if (m === "whatsapp") return "WhatsApp";
    if (m === "telegram") return "Telegram";
    if (m === "anruf") return "Anruf";
    return "App-Chat";
  }

  function statusLabel(st) {
    const s = String(st || "offen").toLowerCase();
    if (s === "in_bearbeitung") return "In Bearbeitung";
    if (s === "wartet_auf_kunde" || s === "beantwortet") return "Wartet auf Kunde";
    if (s === "erledigt" || s === "closed") return "Erledigt";
    return "Offen";
  }

  function statusColors(st) {
    const s = String(st || "offen").toLowerCase();
    if (s === "erledigt" || s === "closed") return { bg: "#dcfce7", fg: "#15803d" };
    if (s === "in_bearbeitung") return { bg: "#dbeafe", fg: "#1d4ed8" };
    if (s === "wartet_auf_kunde" || s === "beantwortet") return { bg: "#fef3c7", fg: "#92400e" };
    return { bg: "#fee2e2", fg: "#b91c1c" };
  }

  function renderMediaPreviewHtml(msg) {
    if (!msg || !msg.mediaUrl) return "";
    const url = esc(msg.mediaUrl);
    const mt = String(msg.mediaType || "").toLowerCase();
    if (mt.startsWith("image/") || mt === "image") {
      return `<div style="margin-top:6px;"><img src="${url}" alt="Anhang" style="max-width:220px;max-height:160px;border-radius:8px;display:block;border:1px solid #d1d5db;"></div>`;
    }
    if (mt.startsWith("video/") || mt === "video") {
      return `<div style="margin-top:6px;"><video src="${url}" controls style="max-width:240px;max-height:160px;border-radius:8px;display:block;"></video></div>`;
    }
    if (mt.startsWith("audio/") || mt === "audio") {
      return `<div style="margin-top:6px;"><audio src="${url}" controls style="max-width:240px;"></audio></div>`;
    }
    return `<div style="margin-top:6px;"><a href="${url}" target="_blank" rel="noopener" style="font-size:12px;font-weight:700;color:#dc2626;">PDF / Datei öffnen: ${esc(msg.mediaName || "Anhang")}</a></div>`;
  }

  function openTicketDetailModal(ticket, ctx) {
    document.getElementById("fkUnifiedTicketModal")?.remove();
    const actor = getActor(ctx);
    const customers = Array.isArray(ctx && ctx.members) ? ctx.members : [];
    const backdrop = document.createElement("div");
    backdrop.id = "fkUnifiedTicketModal";
    backdrop.className = "ext-modal-backdrop";

    let unsubMsgs = null;
    const close = () => {
      if (typeof unsubMsgs === "function") { try { unsubMsgs(); } catch (_) {} }
      backdrop.remove();
    };

    const stCol = statusColors(ticket.status);
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Ticket Details" style="width:760px;max-width:95vw;height:620px;max-height:92vh;">
        <div class="ext-modal-head">
          <div>
            <h3>${esc(ticket.ticketNumber || ticket.id)} · ${esc(ticket.customerName || "Unbekannter Kontakt")}</h3>
            <small>Medium: ${esc(mediumLabel(ticket.medium))} · Kategorie: ${esc(ticket.category || "Allgemein")} · Erstellt: ${esc(formatBerlinDateTime(ticket.createdAt))}</small>
          </div>
          <button type="button" class="um-modal-close" id="fkTkCloseBtn" aria-label="Schließen">×</button>
        </div>
        <div class="ext-modal-body">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;border:1px solid #e5e7eb;background:#f9fafb;margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:700;background:${stCol.bg};color:${stCol.fg};">${esc(statusLabel(ticket.status))}</span>
              <select id="fkTkStatusSel" class="ext-filter-sel" style="padding:4px 8px;font-size:12px;">
                <option value="offen" ${ticket.status === "offen" ? "selected" : ""}>Offen</option>
                <option value="in_bearbeitung" ${ticket.status === "in_bearbeitung" ? "selected" : ""}>In Bearbeitung</option>
                <option value="wartet_auf_kunde" ${ticket.status === "wartet_auf_kunde" ? "selected" : ""}>Wartet auf Kunde</option>
                <option value="erledigt" ${ticket.status === "erledigt" ? "selected" : ""}>Erledigt</option>
              </select>
              <span style="font-size:12px;">Zuständig: <strong>${esc(ticket.assignedToName || "Nicht zugewiesen")}</strong>${ticket.assignedAt ? ` (${esc(formatBerlinDateTime(ticket.assignedAt))})` : ""}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkTkClaimBtn" style="padding:5px 10px;font-size:12px;">Ich übernehme</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkTkBotToggleBtn" style="padding:5px 10px;font-size:12px;">${ticket.botPaused ? "Bot wieder freigeben" : "Bot pausieren"}</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkTkFollowUpBtn" style="padding:5px 10px;font-size:12px;">Wiedervorlage</button>
            </div>
          </div>

          ${ticket.relatedTicketIds && ticket.relatedTicketIds.length ? `
            <div style="font-size:11.5px;color:#4b5563;margin-bottom:8px;">
              Verweis auf frühere Tickets dieses Kunden: <strong>${esc(ticket.relatedTicketIds.join(", "))}</strong>
            </div>` : ""}

          ${ticket.contactUnknown ? `
            <div class="ac-warn-banner" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <span>Unbekannter Absender – manuell einem Kundenkonto zuordnen:</span>
              <div style="display:flex;gap:6px;align-items:center;">
                <select id="fkTkLinkCustSel" class="ext-filter-sel" style="max-width:220px;font-size:12px;">
                  <option value="">Kunde wählen…</option>
                  ${customers.slice(0, 100).map(c => `<option value="${esc(c.docId || c.uid)}">${esc(c.username || c.view_username || c.uid)}</option>`).join("")}
                </select>
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkTkLinkCustBtn" style="padding:4px 9px;font-size:12px;">Zuordnen</button>
              </div>
            </div>` : ""}

          <div id="fkTkMessagesWrap" style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;background:#ffffff;min-height:170px;max-height:220px;overflow-y:auto;margin-bottom:10px;">
            <div style="font-size:12px;color:#6b7280;">Nachrichtenverlauf wird live aus der Cloud geladen…</div>
          </div>

          <div style="border:1px solid #d1d5db;border-radius:10px;padding:10px;background:#f9fafb;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <label style="font-size:12px;font-weight:700;">Antwort-Medium:</label>
                <select id="fkTkReplyMedium" class="ext-filter-sel" style="padding:4px 8px;font-size:12px;">
                  <option value="chat" ${ticket.medium === "chat" ? "selected" : ""}>App-Chat</option>
                  <option value="email" ${ticket.medium === "email" ? "selected" : ""}>E-Mail</option>
                  <option value="whatsapp" ${ticket.medium === "whatsapp" ? "selected" : ""}>WhatsApp Business</option>
                  <option value="telegram" ${ticket.medium === "telegram" ? "selected" : ""}>Telegram Bot</option>
                </select>
                <label style="font-size:12px;display:inline-flex;align-items:center;gap:4px;">
                  <input type="checkbox" id="fkTkInternalNoteChk"> Interne Notiz (nur Mitarbeiter)
                </label>
              </div>
              <small style="opacity:.75;">Antwortender Mitarbeiter: <strong>${esc(actor.staffName)}</strong></small>
            </div>
            <textarea id="fkTkReplyText" rows="2" class="ext-filter-inp" style="width:100%;box-sizing:border-box;resize:vertical;" placeholder="Antwort an den Kunden oder interne Notiz schreiben…"></textarea>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;flex-wrap:wrap;">
              <input type="url" id="fkTkMediaUrl" class="ext-filter-inp" style="flex:1;min-width:180px;font-size:12px;" placeholder="Optional: Anhang-URL (Bild, Video, PDF, Audio)">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkTkSendBtn">Antwort senden</button>
            </div>
            <div id="fkTkActionMsg" style="display:none;margin-top:6px;font-size:12px;"></div>
          </div>
        </div>
        <div class="ext-modal-foot" style="justify-content:space-between;">
          <div style="display:flex;gap:8px;">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkTkArchiveBtn">${ticket.archived ? "Wiederherstellen" : "In Cloud archivieren"}</button>
            <button type="button" class="um-act-btn is-danger" id="fkTkDeleteBtn">Echt in Cloud löschen</button>
          </div>
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkTkFooterClose">Schließen</button>
        </div>
      </div>`;

    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", ev => { if (ev.target === backdrop) close(); });
    backdrop.querySelector("#fkTkCloseBtn").onclick = close;
    backdrop.querySelector("#fkTkFooterClose").onclick = close;

    const msgBox = backdrop.querySelector("#fkTkMessagesWrap");
    const actionMsg = backdrop.querySelector("#fkTkActionMsg");
    const showMsg = (txt, isErr) => {
      actionMsg.style.display = "block";
      actionMsg.style.color = isErr ? "#b91c1c" : "#15803d";
      actionMsg.textContent = txt;
    };

    if (global.FKCloud && typeof global.FKCloud.subscribeUnifiedTicketMessages === "function") {
      unsubMsgs = global.FKCloud.subscribeUnifiedTicketMessages(
        ticket.id,
        (msgs, meta) => {
          if (!msgBox.isConnected) return;
          if (!msgs.length) {
            msgBox.innerHTML = `<div style="font-size:12px;color:#6b7280;">Noch keine Nachrichten im Verlauf (${esc(meta.source)} · Stand: ${esc(formatBerlinDateTime(meta.syncedAt))}).</div>`;
            return;
          }
          msgBox.innerHTML = msgs.map(m => {
            const isInt = !!m.internalOnly || m.senderRole === "internal_note" || m.senderRole === "system";
            const isStaff = m.senderRole === "staff";
            const isBot = m.senderRole === "bot";
            const bg = isInt ? "#fffbeb" : (isStaff ? "#fef2f2" : (isBot ? "#eff6ff" : "#f3f4f6"));
            const border = isInt ? "#f59e0b" : (isStaff ? "#fecaca" : (isBot ? "#bfdbfe" : "#e5e7eb"));
            const senderLbl = isInt
              ? `Interne Notiz · ${m.staffName || m.senderName || "Team"}`
              : (isStaff ? `Kundenservice · ${m.staffName || m.senderName || "Mitarbeiter"}` : (isBot ? "FitnessKind Service-Bot (automatisch)" : (m.senderName || ticket.customerName || "Kunde")));
            const delivStatus = m.deliveryStatus || "";
            const delivColor = delivStatus === "fehlgeschlagen" ? "#b91c1c" : (delivStatus === "zugestellt" || delivStatus === "gesendet" ? "#15803d" : "#6b7280");
            return `
              <div style="border:1px solid ${border};background:${bg};border-radius:10px;padding:8px 10px;margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;margin-bottom:4px;">
                  <strong>${esc(senderLbl)}</strong>
                  <span style="color:#6b7280;">${esc(mediumLabel(m.medium))} · ${esc(formatBerlinDateTime(m.timestamp))}</span>
                </div>
                <div style="font-size:13px;white-space:pre-wrap;color:#111827;">${esc(m.text || "")}</div>
                ${renderMediaPreviewHtml(m)}
                ${delivStatus ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px;font-size:11px;color:${delivColor};">
                    <span>Versandstatus: <strong>${esc(delivStatus)}</strong>${m.deliveryError ? " – " + esc(m.deliveryError) : ""}</span>
                    ${delivStatus === "fehlgeschlagen" ? `<button type="button" class="onboarding-btn-secondary wt-preview-btn" data-retry-msg="${esc(m.id)}" data-retry-text="${esc(m.text || "")}" data-retry-medium="${esc(m.medium || ticket.medium)}" style="padding:2px 7px;font-size:11px;">Wiederholen</button>` : ""}
                  </div>` : ""}
              </div>`;
          }).join("");
          msgBox.scrollTop = msgBox.scrollHeight;
          msgBox.querySelectorAll("[data-retry-msg]").forEach(btn => {
            btn.onclick = async () => {
              btn.disabled = true;
              try {
                await global.FKCloud.sendUnifiedTicketReply({
                  ticketId: ticket.id,
                  text: btn.getAttribute("data-retry-text") || "",
                  medium: btn.getAttribute("data-retry-medium") || ticket.medium,
                  senderRole: "staff",
                  staffName: actor.staffName
                });
                showMsg("Erneuter Versand ausgelöst.", false);
              } catch (err) {
                showMsg("Wiederholen fehlgeschlagen: " + ((err && err.message) || err), true);
              } finally {
                btn.disabled = false;
              }
            };
          });
        },
        err => {
          msgBox.innerHTML = `<div class="ac-err-banner">Listener-Fehler (Nachrichtenverlauf): ${esc((err && err.message) || err)}</div>`;
        }
      );
    }

    backdrop.querySelector("#fkTkStatusSel").onchange = async ev => {
      try {
        await global.FKCloud.updateUnifiedTicketFields(ticket.id, { status: ev.target.value });
        showMsg("Status aktualisiert: " + statusLabel(ev.target.value), false);
      } catch (err) {
        showMsg("Status-Fehler: " + ((err && err.message) || err), true);
      }
    };

    backdrop.querySelector("#fkTkClaimBtn").onclick = async () => {
      try {
        await global.FKCloud.claimUnifiedTicket(ticket.id, actor);
        showMsg(`Übernommen von ${actor.staffName} – Bot in diesem Ticket pausiert.`, false);
      } catch (err) {
        showMsg("Fehler bei Übernahme: " + ((err && err.message) || err), true);
      }
    };

    backdrop.querySelector("#fkTkBotToggleBtn").onclick = async () => {
      try {
        const nextPaused = !ticket.botPaused;
        await global.FKCloud.setTicketBotPaused(ticket.id, nextPaused, actor.staffName);
        ticket.botPaused = nextPaused;
        backdrop.querySelector("#fkTkBotToggleBtn").textContent = nextPaused ? "Bot wieder freigeben" : "Bot pausieren";
        showMsg(nextPaused ? "Bot in diesem Ticket pausiert." : "Bot wieder freigegeben.", false);
      } catch (err) {
        showMsg("Bot-Umschaltung fehlgeschlagen: " + ((err && err.message) || err), true);
      }
    };

    backdrop.querySelector("#fkTkFollowUpBtn").onclick = () => {
      if (global.FKStudioExtensions && typeof global.FKStudioExtensions.openFollowUpModal === "function") {
        global.FKStudioExtensions.openFollowUpModal({
          sourceType: ticket.medium || "ticket",
          sourceId: ticket.id,
          customerUid: ticket.customerUid || "",
          customerName: ticket.customerName || "",
          subject: `${ticket.ticketNumber || ticket.id}: ${ticket.category || "Ticket"}`
        }, ctx);
      }
    };

    backdrop.querySelector("#fkTkLinkCustBtn")?.addEventListener("click", async () => {
      const sel = backdrop.querySelector("#fkTkLinkCustSel");
      const cid = sel ? sel.value : "";
      if (!cid) { showMsg("Bitte zuerst ein Kundenkonto auswählen.", true); return; }
      try {
        const res = await global.FKCloud.linkTicketToCustomer(ticket.id, cid);
        showMsg(`Ticket erfolgreich zugeordnet an: ${res.customerName}`, false);
      } catch (err) {
        showMsg("Zuordnung fehlgeschlagen: " + ((err && err.message) || err), true);
      }
    });

    backdrop.querySelector("#fkTkSendBtn").onclick = async () => {
      const txt = (backdrop.querySelector("#fkTkReplyText").value || "").trim();
      const mediaUrl = (backdrop.querySelector("#fkTkMediaUrl").value || "").trim();
      const isInternalNote = !!backdrop.querySelector("#fkTkInternalNoteChk").checked;
      const medium = backdrop.querySelector("#fkTkReplyMedium").value || ticket.medium;
      if (!txt && !mediaUrl) { showMsg("Bitte Antworttext oder Anhang-URL eingeben.", true); return; }
      try {
        const res = await global.FKCloud.sendUnifiedTicketReply({
          ticketId: ticket.id,
          text: txt,
          mediaUrl,
          mediaType: mediaUrl ? (/\.(png|jpe?g|gif|webp)(\?|$)/i.test(mediaUrl) ? "image/jpeg" : (/\.pdf(\?|$)/i.test(mediaUrl) ? "application/pdf" : (/\.(mp3|ogg|wav|m4a)(\?|$)/i.test(mediaUrl) ? "audio/mpeg" : "video/mp4"))) : "",
          mediaName: mediaUrl ? mediaUrl.split("/").pop().split("?")[0] : "",
          medium,
          senderRole: "staff",
          staffName: actor.staffName,
          isInternalNote
        });
        backdrop.querySelector("#fkTkReplyText").value = "";
        backdrop.querySelector("#fkTkMediaUrl").value = "";
        showMsg(isInternalNote
          ? "Interne Notiz gespeichert."
          : (res.deliveryStatus === "fehlgeschlagen" ? `Gespeichert – Versand fehlgeschlagen: ${res.deliveryError}` : `Antwort über ${mediumLabel(medium)} gesendet (${actor.staffName}).`),
          res.deliveryStatus === "fehlgeschlagen");
      } catch (err) {
        showMsg("Senden fehlgeschlagen: " + ((err && err.message) || err), true);
      }
    };

    backdrop.querySelector("#fkTkArchiveBtn").onclick = async () => {
      try {
        await global.FKCloud.updateUnifiedTicketFields(ticket.id, { archived: !ticket.archived });
        close();
      } catch (err) {
        showMsg("Archivierung fehlgeschlagen: " + ((err && err.message) || err), true);
      }
    };

    backdrop.querySelector("#fkTkDeleteBtn").onclick = async () => {
      if (!confirm(`Ticket ${ticket.ticketNumber || ticket.id} wirklich dauerhaft in der Cloud löschen?`)) return;
      try {
        await global.FKCloud.deleteUnifiedTicket(ticket.id);
        close();
      } catch (err) {
        showMsg("Löschen fehlgeschlagen: " + ((err && err.message) || err), true);
      }
    };
  }

  function renderUnifiedTicketsTable(mediumFilter, ctx) {
    const q = state.filterSearch.trim().toLowerCase();
    const list = state.tickets.filter(t => {
      if (!state.showArchived && t.archived) return false;
      if (state.showArchived && !t.archived) return false;
      if (mediumFilter !== "alle" && t.medium !== mediumFilter) return false;
      if (state.filterStatus !== "all" && t.status !== state.filterStatus) return false;
      if (q) {
        const hay = `${t.ticketNumber || ""} ${t.customerName || ""} ${t.category || ""} ${t.subject || ""} ${t.lastMessage || ""} ${t.assignedToName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const unreadSum = list.reduce((acc, t) => acc + Number(t.unreadCount || 0), 0);
    const syncLbl = `Quelle: ${state.ticketsMeta.source} · Stand: ${formatBerlinDateTime(state.ticketsMeta.syncedAt)}`;

    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <select id="fkTmStatusFilter" class="ext-filter-sel">
            <option value="all" ${state.filterStatus === "all" ? "selected" : ""}>Alle Status</option>
            <option value="offen" ${state.filterStatus === "offen" ? "selected" : ""}>Offen</option>
            <option value="in_bearbeitung" ${state.filterStatus === "in_bearbeitung" ? "selected" : ""}>In Bearbeitung</option>
            <option value="wartet_auf_kunde" ${state.filterStatus === "wartet_auf_kunde" ? "selected" : ""}>Wartet auf Kunde</option>
            <option value="erledigt" ${state.filterStatus === "erledigt" ? "selected" : ""}>Erledigt</option>
          </select>
          <input type="search" id="fkTmSearchInp" class="ext-filter-inp" placeholder="Suche nach Ticket-ID, Kunde, Thema…" value="${esc(state.filterSearch)}">
          <label style="font-size:12.5px;display:inline-flex;align-items:center;gap:5px;">
            <input type="checkbox" id="fkTmArchChk" ${state.showArchived ? "checked" : ""}> Archiv anzeigen
          </label>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <span style="font-size:12px;color:#4b5563;">Treffer: <strong>${list.length}</strong> · Ungelesen: <strong>${unreadSum}</strong> · ${esc(syncLbl)}</span>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkTmNewTestTicketBtn">Nachricht / Ticket erfassen</button>
        </div>
      </div>

      ${state.ticketsMeta.error ? `<div class="ac-err-banner">Listener-Fehler (support_tickets): ${esc(state.ticketsMeta.error)}</div>` : ""}

      <div class="um-table-wrap">
        ${list.length ? `
          <table class="data-table">
            <thead>
              <tr>
                <th>Ticket-ID &amp; Medium</th>
                <th>Kunde / Kontakt</th>
                <th>Kategorie &amp; Letzte Nachricht</th>
                <th>Status &amp; Zuständig</th>
                <th>Aktualisiert</th>
                <th>Aktion</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(t => {
                const sc = statusColors(t.status);
                return `
                  <tr>
                    <td>
                      <strong>${esc(t.ticketNumber || t.id)}</strong><br>
                      <span style="font-size:11.5px;padding:1px 7px;border-radius:999px;background:#f3f4f6;color:#374151;font-weight:700;">${esc(mediumLabel(t.medium))}</span>
                      ${t.botPaused ? `<span style="font-size:11px;color:#b45309;font-weight:700;margin-left:4px;">Bot pausiert</span>` : ""}
                    </td>
                    <td>
                      <strong>${esc(t.customerName || "Unbekannt")}</strong>
                      ${t.contactUnknown ? `<div style="font-size:11px;color:#b45309;">Unbekannter Kontakt</div>` : ""}
                      ${t.unreadCount > 0 ? `<span style="display:inline-block;padding:1px 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:11px;font-weight:700;">${t.unreadCount} neu</span>` : ""}
                    </td>
                    <td>
                      <strong>${esc(t.category || "Allgemein")}</strong>
                      <div style="font-size:12px;opacity:.8;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(t.lastMessage || "—")}</div>
                    </td>
                    <td>
                      <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${sc.bg};color:${sc.fg};">${esc(statusLabel(t.status))}</span>
                      <div style="font-size:11.5px;opacity:.8;margin-top:2px;">${esc(t.assignedToName || "Nicht übernommen")}</div>
                    </td>
                    <td style="font-size:12px;white-space:nowrap;">${esc(formatBerlinDateTime(t.lastActivityAt || t.updatedAt))}</td>
                    <td><button type="button" class="onboarding-btn-secondary wt-preview-btn" data-open-unified-ticket="${esc(t.id)}">Öffnen</button></td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
        ` : `
          <div class="um-empty-state">
            <p><strong>Keine Tickets in dieser Ansicht</strong></p>
            <p>Eingehende Nachrichten aus App-Chat, E-Mail, WhatsApp und Telegram werden automatisch nach der 7-Tage-Regel zugeordnet (${esc(syncLbl)}).</p>
          </div>`}
      </div>`;
  }

  function openNewTicketOrSimulateModal(ctx, defaultMedium) {
    document.getElementById("fkTmSimModal")?.remove();
    const backdrop = document.createElement("div");
    backdrop.id = "fkTmSimModal";
    backdrop.className = "ext-modal-backdrop";
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Ticket / Kanal-Nachricht erfassen">
        <div class="ext-modal-head">
          <h3>Nachricht / Ticket erfassen (inkl. 7-Tage-Erkennung &amp; Bot)</h3>
          <button type="button" class="um-modal-close" id="fkSimClose">×</button>
        </div>
        <div class="ext-modal-body">
          <div class="ext-field-row">
            <div class="ext-field">
              <label>Medium</label>
              <select id="fkSimMedium">
                <option value="chat" ${defaultMedium === "chat" ? "selected" : ""}>App-Chat</option>
                <option value="whatsapp" ${defaultMedium === "whatsapp" ? "selected" : ""}>WhatsApp Business</option>
                <option value="telegram" ${defaultMedium === "telegram" ? "selected" : ""}>Telegram Bot</option>
                <option value="email" ${defaultMedium === "email" ? "selected" : ""}>E-Mail (Entwurf / Freigabe)</option>
              </select>
            </div>
            <div class="ext-field">
              <label>Kategorie</label>
              <select id="fkSimCat">
                <option value="Allgemein">Allgemein</option>
                <option value="Vertrag">Vertrag</option>
                <option value="Training">Training</option>
                <option value="Kurse">Kurse</option>
                <option value="Studios">Studios</option>
                <option value="Stammdaten">Stammdaten</option>
                <option value="Zahlung">Zahlung</option>
              </select>
            </div>
          </div>
          <div class="ext-field-row">
            <div class="ext-field">
              <label>Absender-Name</label>
              <input type="text" id="fkSimName" placeholder="z. B. Max Mustermann">
            </div>
            <div class="ext-field">
              <label>Kontakt (E-Mail / Handynummer / Telegram-ID / UID)</label>
              <input type="text" id="fkSimContact" placeholder="z. B. +491701234567 oder kunde@domain.de">
            </div>
          </div>
          <div class="ext-field">
            <label>Nachrichtentext</label>
            <textarea id="fkSimText" rows="3" placeholder="Nachricht eingeben (z. B. Öffnungszeiten, Kurse, Preise, Trainingsplan-Beratung, oder eigenes Anliegen)…"></textarea>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin:8px 0;">
            <input type="checkbox" id="fkSimRunBot" checked> Einheitlichen Bot direkt ausführen (E-Mail erstellt Entwurf statt Direkt-Bot)
          </label>
          <div id="fkSimFeedback" style="display:none;padding:9px 12px;border-radius:8px;font-size:12.5px;margin-top:8px;"></div>
        </div>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkSimCancel">Schließen</button>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkSimSubmit">In Cloud erfassen</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener("click", ev => { if (ev.target === backdrop) close(); });
    backdrop.querySelector("#fkSimClose").onclick = close;
    backdrop.querySelector("#fkSimCancel").onclick = close;
    backdrop.querySelector("#fkSimSubmit").onclick = async () => {
      const medium = backdrop.querySelector("#fkSimMedium").value;
      const category = backdrop.querySelector("#fkSimCat").value;
      const customerName = backdrop.querySelector("#fkSimName").value.trim() || "Kontakt";
      const contact = backdrop.querySelector("#fkSimContact").value.trim();
      const text = backdrop.querySelector("#fkSimText").value.trim();
      const runBot = !!backdrop.querySelector("#fkSimRunBot").checked;
      const fb = backdrop.querySelector("#fkSimFeedback");
      if (!text) {
        fb.style.display = "block"; fb.style.background = "#fef2f2"; fb.style.color = "#991b1b";
        fb.textContent = "Bitte einen Nachrichtentext eingeben.";
        return;
      }
      const payload = {
        medium,
        category,
        customerName,
        text,
        senderAddress: medium === "email" ? contact : "",
        senderPhone: medium === "whatsapp" ? contact : "",
        telegramId: medium === "telegram" ? contact : "",
        customerUid: medium === "chat" ? contact : "",
        botConfig: state.botConfig,
        studios: (ctx && ctx.studios) || [],
        courses: global.ALL_COURSES || [],
        memberships: (ctx && ctx.contracts) || [],
        surveys: state.surveys
      };
      try {
        let res;
        if (runBot && global.FKUnifiedBot && typeof global.FKUnifiedBot.processIncomingMessage === "function") {
          res = await global.FKUnifiedBot.processIncomingMessage(payload);
        } else {
          res = await global.FKCloud.routeIncomingTicketMessage(payload);
        }
        fb.style.display = "block"; fb.style.background = "#f0fdf4"; fb.style.color = "#166534";
        fb.textContent = `Erfasst (${res.routeAction || res.action}) · Ticket-ID: ${(res.ticket && res.ticket.ticketNumber) || res.ticketId}${res.botMode ? " · Bot: " + res.botMode : ""}`;
      } catch (err) {
        fb.style.display = "block"; fb.style.background = "#fef2f2"; fb.style.color = "#991b1b";
        fb.textContent = "Fehler: " + ((err && err.message) || err);
      }
    };
  }

  function renderConnectionsTabHtml() {
    const wa = state.connections.whatsapp || {};
    const tg = state.connections.telegram || {};
    const syncLbl = `Quelle: ${state.connectionsMeta.source} · Stand: ${formatBerlinDateTime(state.connectionsMeta.syncedAt)}`;
    const waOnline = !!wa.connected;
    const tgOnline = !!tg.connected;

    return `
      <div style="margin-bottom:12px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button type="button" class="um-filter-pill${state.connSubTab === "whatsapp" ? " active" : ""}" data-conn-sub="whatsapp">WhatsApp Business Platform (${waOnline ? "Verbunden" : "Einrichtung nötig"})</button>
          <button type="button" class="um-filter-pill${state.connSubTab === "telegram" ? " active" : ""}" data-conn-sub="telegram">Telegram Bot API (${tgOnline ? "Verbunden" : "Einrichtung nötig"})</button>
        </div>
        <div style="font-size:12px;color:#4b5563;">${esc(syncLbl)}</div>
        ${state.connectionsMeta.error ? `<div class="ac-err-banner" style="margin-top:8px;">Listener-Fehler: ${esc(state.connectionsMeta.error)}</div>` : ""}
      </div>

      ${state.connSubTab === "whatsapp" ? `
        <div class="home-dash-panel" style="margin-bottom:14px;">
          <div class="home-dash-panel-head">
            <h3>WhatsApp Business Platform (Offizielle Meta Cloud API)</h3>
            <span style="padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${waOnline ? "#dcfce7" : "#fef3c7"};color:${waOnline ? "#15803d" : "#92400e"};">${waOnline ? "ONLINE" : "Bereit – Live-Verbindung braucht Einrichtung"}</span>
          </div>
          <div class="ac-warn-banner">
            <strong>Ehrlicher Hinweis &amp; Pflichtregeln (Meta WhatsApp Business API):</strong><br>
            - Keine inoffiziellen Web-WhatsApp-Hacks (Sperr-Risiko). Ausschliesslich offizielle Meta WhatsApp Business Platform.<br>
            - <strong>24-Stunden-Fenster:</strong> Nach einer Kunden-Nachricht sind freie Antworten 24 Stunden lang möglich. Außerhalb dieses Fensters dürfen nur von Meta freigegebene Vorlagen (Templates) versendet werden.<br>
            - <strong>Kosten-Hinweis:</strong> Kunden-initiierte Service-Gespräche im 24h-Fenster sind laut Meta-Preismodell meist kostenfrei bzw. im Freikontingent; proaktive Vorlagen (Marketing/Utility/Auth) berechnet Meta direkt pro zugestellter Konversation im Meta Business Konto.
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-bottom:14px;">
            <div style="border:1px solid #d1d5db;border-radius:10px;padding:12px;background:#f9fafb;">
              <h4 style="margin:0 0 6px;">Weg A: Eigene neue Studio-Nummer registrieren</h4>
              <ol style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.55;">
                <li>Meta Business Portfolio &amp; Meta Developer App (Typ: Business) anlegen und Produkt <strong>WhatsApp</strong> hinzufügen.</li>
                <li>Neue Festnetz- oder Mobilnummer im WhatsApp Manager eintragen und per SMS oder Sprachanruf verifizieren.</li>
                <li>System-Nutzer im Business Manager anlegen und dauerhaftes Access-Token mit <code>whatsapp_business_messaging</code> erzeugen.</li>
                <li>Phone Number ID, WABA-ID und Token unten geschützt eintragen und Webhook-URL hinterlegen.</li>
              </ol>
            </div>
            <div style="border:1px solid #f59e0b;border-radius:10px;padding:12px;background:#fffbeb;">
              <h4 style="margin:0 0 6px;">Weg B: Bestehende Studio-Nummer migrieren</h4>
              <div style="font-size:12px;color:#92400e;font-weight:700;margin-bottom:6px;">
                WARNUNG: Nach der Migration zur WhatsApp Business Platform läuft diese Nummer NICHT mehr normal in der regulären WhatsApp-Smartphone-App! Alle Chats laufen ab dann ausschließlich über das Ticket Management im Studiomanager.
              </div>
              <ol style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.55;">
                <li>Wichtige Chats vorher lokal sichern.</li>
                <li>In der bestehenden WhatsApp-App Konto für diese Nummer unter <em>Einstellungen → Konto → Konto löschen</em> freigeben (ca. 3 Min. warten).</li>
                <li>Dieselbe Studio-Nummer anschließend in der Meta WhatsApp Business Platform registrieren &amp; verifizieren.</li>
                <li>Nummer-ID, WABA-ID, Token und Webhook unten speichern und Verbindung testen.</li>
              </ol>
            </div>
          </div>

          <div class="um-grid-3">
            <div class="wb-field">
              <label>Nummern-Modus</label>
              <select id="fkWaNumberMode">
                <option value="new_number" ${wa.numberMode !== "existing_studio_migration" ? "selected" : ""}>Neue Nummer (Weg A)</option>
                <option value="existing_studio_migration" ${wa.numberMode === "existing_studio_migration" ? "selected" : ""}>Bestehende Studio-Nummer migriert (Weg B)</option>
              </select>
            </div>
            <div class="wb-field"><label>Studio-Rufnummer (E.164)</label><input type="text" id="fkWaPhone" placeholder="+49..." value="${esc(wa.phoneNumber || "")}"></div>
            <div class="wb-field"><label>Phone Number ID (Meta)</label><input type="text" id="fkWaPhoneId" placeholder="z. B. 109876543210" value="${esc(wa.phoneNumberId || "")}"></div>
          </div>
          <div class="um-grid-3">
            <div class="wb-field"><label>WhatsApp Business Account ID (WABA)</label><input type="text" id="fkWaWabaId" value="${esc(wa.wabaId || "")}"></div>
            <div class="wb-field"><label>Meta System-User Access Token (maskiert: ${esc(wa.accessTokenMasked || "—")})</label><input type="password" id="fkWaToken" autocomplete="new-password" placeholder="Leer lassen um bestehenden Token zu behalten"></div>
            <div class="wb-field"><label>Webhook Verify Token (maskiert: ${esc(wa.webhookSecretMasked || "—")})</label><input type="password" id="fkWaVerifyToken" autocomplete="new-password" placeholder="Eigenes Webhook-Geheimnis"></div>
          </div>
          <div class="wb-field">
            <label>Webhook-Endpunkt-URL (in Meta Developer Console eintragen)</label>
            <input type="url" id="fkWaWebhookUrl" placeholder="https://deine-domain.de/api/webhooks/whatsapp" value="${esc(wa.webhookUrl || "")}">
          </div>
          <div class="wb-field">
            <label>Freigegebene Meta-Vorlagen (für Versand außerhalb des 24-Stunden-Fensters, 1 Name pro Zeile)</label>
            <textarea id="fkWaTemplates" rows="2" placeholder="z. B. termin_bestaetigung&#10;ticket_rueckmeldung">${esc((Array.isArray(wa.approvedTemplates) ? wa.approvedTemplates : ["ticket_rueckmeldung", "termin_erinnerung"]).join("\n"))}</textarea>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkWaSaveBtn">Konfiguration speichern</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkWaTestBtn">Verbindung testen</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkWaDisconnectBtn">Verbindung trennen</button>
          </div>
          <div id="fkWaFeedback" style="margin-top:8px;font-size:12.5px;color:${wa.lastError ? "#b91c1c" : "#374151"};">
            ${wa.lastCheckedAt ? `Letzte Prüfung: ${esc(formatBerlinDateTime(wa.lastCheckedAt))}` : "Noch nicht geprüft"}${wa.lastError ? " · Fehler: " + esc(wa.lastError) : ""}
          </div>
        </div>
      ` : `
        <div class="home-dash-panel" style="margin-bottom:14px;">
          <div class="home-dash-panel-head">
            <h3>Telegram Bot API (Offiziell über BotFather)</h3>
            <span style="padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${tgOnline ? "#dcfce7" : "#fef3c7"};color:${tgOnline ? "#15803d" : "#92400e"};">${tgOnline ? "ONLINE" : "Bereit – Live-Verbindung braucht Einrichtung"}</span>
          </div>
          <div style="border:1px solid #d1d5db;border-radius:10px;padding:12px;background:#f9fafb;margin-bottom:12px;">
            <h4 style="margin:0 0 6px;">Schritt-für-Schritt-Anleitung (BotFather)</h4>
            <ol style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.55;">
              <li>In Telegram den offiziellen Kontakt <strong>@BotFather</strong> öffnen und <code>/newbot</code> senden.</li>
              <li>Anzeigenamen (z. B. <em>FitnessKind Kundenservice</em>) und Benutzernamen (endet auf <code>bot</code>) vergeben.</li>
              <li>Den erhaltenen HTTP-API-Token unten geschützt einfügen – niemals ins Git-Repo oder in Chats kopieren!</li>
              <li>HTTPS-Webhook-URL hinterlegen und über <strong>Verbindung testen</strong> prüfen (echter <code>getMe</code>-Abruf).</li>
              <li>Kunden verbinden ihr Konto per persönlichem Verbindungs-Code (<code>FK-TG-XXXXXX</code>) im Chat mit dem Bot.</li>
            </ol>
          </div>
          <div class="um-grid-3">
            <div class="wb-field"><label>Bot-Username</label><input type="text" id="fkTgUsername" placeholder="@FitnessKindServiceBot" value="${esc(tg.botUsername || "")}"></div>
            <div class="wb-field"><label>Bot-Token (maskiert: ${esc(tg.botTokenMasked || "—")})</label><input type="password" id="fkTgToken" autocomplete="new-password" placeholder="Leer lassen um bestehenden Token zu behalten"></div>
            <div class="wb-field"><label>Webhook-URL (HTTPS)</label><input type="url" id="fkTgWebhookUrl" placeholder="https://deine-domain.de/api/webhooks/telegram" value="${esc(tg.webhookUrl || "")}"></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkTgSaveBtn">Konfiguration speichern</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkTgTestBtn">Verbindung testen (getMe)</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkTgDisconnectBtn">Verbindung trennen</button>
          </div>
          <div id="fkTgFeedback" style="margin-top:8px;font-size:12.5px;color:${tg.lastError ? "#b91c1c" : "#374151"};">
            ${tg.lastCheckedAt ? `Letzte Prüfung: ${esc(formatBerlinDateTime(tg.lastCheckedAt))}` : "Noch nicht geprüft"}${tg.lastError ? " · Fehler: " + esc(tg.lastError) : ""}
          </div>
        </div>
      `}`;
  }

  function renderBotConfigTabHtml(ctx) {
    const cfg = Object.assign({}, global.FKUnifiedBot ? global.FKUnifiedBot.DEFAULT_BOT_CONFIG : {}, state.botConfig);
    const pendingDrafts = state.drafts.filter(d => d.status === "pending");
    const syncLbl = `Quelle: ${state.botConfigMeta.source} · Stand: ${formatBerlinDateTime(state.botConfigMeta.syncedAt)}`;
    const draftsSyncLbl = `Quelle: ${state.draftsMeta.source} · Stand: ${formatBerlinDateTime(state.draftsMeta.syncedAt)}`;

    return `
      <div class="home-dash-panel" style="margin-bottom:14px;">
        <div class="home-dash-panel-head">
          <h3>Einheitlicher Bot (App, WhatsApp, Telegram) &amp; E-Mail-Entwürfe</h3>
          <span style="font-size:12px;color:#4b5563;">${esc(syncLbl)}</span>
        </div>
        <div class="ac-warn-banner">
          <strong>Transparenz- &amp; E-Mail-Regel:</strong> Der Bot gibt sich in allen Kanälen offen als <em>FitnessKind Service-Bot (automatisch)</em> zu erkennen, nutzt ausschließlich echte Studio-Daten und stoppt sofort, sobald ein Mitarbeiter das Ticket übernimmt. Für <strong>E-Mail</strong> gibt es keinen Fake-Bot: eingehende Mails erzeugen Tickets mit Entwurf zur Mitarbeiter-Freigabe (optional reine Eingangsbestätigung mit Ticket-ID). Eigene Adressen wie <code>kundenservice@fitnesskind.de</code> erfordern Domain + Mail-Anbieter (MX/SPF/DKIM/DMARC).
        </div>
        <div class="wb-field">
          <label>Einheitliche Begrüßung (App, WhatsApp &amp; Telegram)</label>
          <textarea id="fkBotGreeting" rows="2">${esc(cfg.greeting || "")}</textarea>
        </div>
        <div class="um-grid-3">
          <label class="wb-check-row"><input type="checkbox" id="fkBotEnabled" ${cfg.enabled !== false ? "checked" : ""}> Einheitlichen Bot aktivieren</label>
          <label class="wb-check-row"><input type="checkbox" id="fkBotDraftOutside" ${cfg.draftOutsideOfficeHours !== false ? "checked" : ""}> Außerhalb Verwaltungszeiten Entwurf zur Freigabe</label>
          <label class="wb-check-row"><input type="checkbox" id="fkBotEmailAck" ${cfg.emailAutoAckEnabled ? "checked" : ""}> E-Mail Auto-Eingangsbestätigung mit Ticket-ID</label>
        </div>
        <div class="um-grid-3" style="margin-top:8px;">
          <div class="wb-field"><label>Verwaltungszeit Start (Stunde MEZ)</label><input type="number" min="0" max="23" id="fkBotStartH" value="${Number(cfg.officeStartHour || 8)}"></div>
          <div class="wb-field"><label>Verwaltungszeit Ende (Stunde MEZ)</label><input type="number" min="1" max="24" id="fkBotEndH" value="${Number(cfg.officeEndHour || 20)}"></div>
          <div class="wb-field"><label>E-Mail Eingangsbestätigung Vorlage</label><input type="text" id="fkBotAckText" value="${esc(cfg.emailAutoAckText || "")}"></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBotSaveCfgBtn">Bot-Einstellungen speichern</button>
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkBotDomainGuideBtn">MX/SPF/DKIM/DMARC Domain-Anleitung öffnen</button>
        </div>
        <div id="fkBotCfgFeedback" style="margin-top:6px;font-size:12px;"></div>
      </div>

      <div class="home-dash-panel">
        <div class="home-dash-panel-head">
          <h3>Antwort-Entwürfe zur Team-Freigabe (${pendingDrafts.length} offen)</h3>
          <span style="font-size:12px;color:#4b5563;">${esc(draftsSyncLbl)}</span>
        </div>
        ${state.draftsMeta.error ? `<div class="ac-err-banner">Listener-Fehler (bot_approval_drafts): ${esc(state.draftsMeta.error)}</div>` : ""}
        ${pendingDrafts.length ? pendingDrafts.map(d => `
          <div style="border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;margin-bottom:8px;background:#f9fafb;">
            <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:4px;">
              <strong>${esc(d.ticketNumber || d.ticketId)} · ${esc(d.customerName)} (${esc(mediumLabel(d.medium))})</strong>
              <span>${esc(formatBerlinDateTime(d.createdAt))}</span>
            </div>
            <div style="font-size:11.5px;color:#92400e;margin-bottom:6px;">Grund: ${esc(d.reason || "")}</div>
            <div style="font-size:12px;color:#4b5563;margin-bottom:6px;">Anfrage: ${esc(d.incomingText || "")}</div>
            <textarea data-draft-text="${esc(d.id)}" rows="2" class="ext-filter-inp" style="width:100%;box-sizing:border-box;">${esc(d.suggestedReply || "")}</textarea>
            <div style="display:flex;gap:8px;margin-top:6px;">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" data-draft-approve="${esc(d.id)}">Freigeben &amp; senden</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-draft-reject="${esc(d.id)}">Verwerfen</button>
            </div>
          </div>
        `).join("") : `<div style="font-size:13px;color:#6b7280;padding:8px 0;">Keine offenen Bot- oder E-Mail-Entwürfe zur Freigabe vorhanden.</div>`}
      </div>`;
  }

  function renderSurveysTabHtml(ctx) {
    const syncLbl = `Quelle: ${state.surveysMeta.source} · Stand: ${formatBerlinDateTime(state.surveysMeta.syncedAt)}`;
    const studios = Array.isArray(ctx && ctx.studios) ? ctx.studios : ["Bergheim"];
    return `
      <div class="home-dash-panel" style="margin-bottom:14px;">
        <div class="home-dash-panel-head">
          <h3>Neue Bot-Umfrage erstellen (App, WhatsApp &amp; Telegram)</h3>
          <span style="font-size:12px;color:#4b5563;">${esc(syncLbl)}</span>
        </div>
        <div class="wb-field"><label>Frage *</label><input type="text" id="fkSurvQuestion" placeholder="z. B. Welchen neuen Kurs wünschst du dir am Abend?"></div>
        <div class="wb-field"><label>Antwort-Optionen (eine Option pro Zeile, mind. 2)</label><textarea id="fkSurvOptions" rows="3" placeholder="Indoor Cycling&#10;Mobility &amp; Stretch&#10;HIIT Express"></textarea></div>
        <div class="um-grid-3">
          <div class="wb-field">
            <label>Zielgruppe</label>
            <select id="fkSurvAudience">
              <option value="alle">Alle Kunden</option>
              <option value="mitglieder">Nur Mitglieder</option>
              <option value="interessenten">Nur Interessenten</option>
              ${studios.map(s => `<option value="studio:${esc(s)}">Studio: ${esc(s)}</option>`).join("")}
            </select>
          </div>
          <div class="wb-field"><label>Laufzeit (Tage)</label><input type="number" min="1" max="90" id="fkSurvDays" value="7"></div>
          <div class="wb-field">
            <label>Kanäle</label>
            <div style="display:flex;gap:10px;padding-top:6px;font-size:12.5px;">
              <label><input type="checkbox" id="fkSurvChApp" checked> App</label>
              <label><input type="checkbox" id="fkSurvChWa" checked> WhatsApp</label>
              <label><input type="checkbox" id="fkSurvChTg" checked> Telegram</label>
            </div>
          </div>
        </div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;margin:6px 0 10px;font-size:12.5px;">
          <label><input type="checkbox" id="fkSurvAnon"> Anonyme Abstimmung</label>
          <label><input type="checkbox" id="fkSurvShowRes" checked> Ergebnis für Teilnehmer sichtbar</label>
          <label><input type="checkbox" id="fkSurvAllowChg" checked> Stimmenänderung erlauben</label>
        </div>
        <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkSurvCreateBtn">Umfrage starten &amp; per Bot verteilen</button>
        <div id="fkSurvFeedback" style="margin-top:6px;font-size:12px;"></div>
      </div>

      ${state.surveysMeta.error ? `<div class="ac-err-banner">Listener-Fehler (bot_surveys): ${esc(state.surveysMeta.error)}</div>` : ""}

      <div>
        ${state.surveys.length ? state.surveys.map(s => `
          <div style="margin-bottom:12px;">
            ${global.FKUnifiedBot ? global.FKUnifiedBot.renderSurveyBarChartHtml(s, { isAdmin: true, interactive: true, voterUid: getActor(ctx).staffUid || "admin_preview", syncedAt: state.surveysMeta.syncedAt }) : ""}
            <div style="display:flex;gap:8px;justify-content:flex-end;margin:-4px 0 8px;">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-surv-csv="${esc(s.id)}">Auswertung als CSV exportieren</button>
              ${s.status === "active" ? `<button type="button" class="onboarding-btn-secondary wt-preview-btn" data-surv-close="${esc(s.id)}">Umfrage beenden</button>` : ""}
            </div>
          </div>
        `).join("") : `<div class="um-empty-state"><p><strong>Noch keine Umfragen erstellt</strong></p><p>Neue Umfragen erscheinen live in App, WhatsApp und Telegram mit Balkendiagramm.</p></div>`}
      </div>`;
  }

  function renderTicketManagementView(container, ctx, startSub) {
    if (!container) return;
    if (startSub) state.activeSub = startSub;
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    startListeners();
    if (global.FKVoicemail && typeof global.FKVoicemail.startListeners === "function") {
      global.FKVoicemail.startListeners();
    }

    const activeTickets = state.tickets.filter(t => !t.archived && t.status !== "erledigt");
    const archivedTickets = state.tickets.filter(t => t.archived || t.status === "erledigt");
    const unassignedTickets = activeTickets.filter(t => !t.assignedToName && !t.assignedToUid);
    const countAll = state.tickets.filter(t => !t.archived).length;
    const countWa = activeTickets.filter(t => t.medium === "whatsapp").length;
    const countTg = activeTickets.filter(t => t.medium === "telegram").length;
    const pendingDrafts = state.drafts.filter(d => d.status === "pending").length;
    const activeSurveys = state.surveys.filter(s => s.status === "active").length;
    const vmStats = (global.FKVoicemail && typeof global.FKVoicemail.getDashboardStats === "function")
      ? global.FKVoicemail.getDashboardStats()
      : { total: 0, totalOpen: 0, callbacksDue: 0 };
    const followStats = (global.FKStudioExtensions && typeof global.FKStudioExtensions.getFollowUpStats === "function")
      ? global.FKStudioExtensions.getFollowUpStats()
      : { due: 0, total: 0 };

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Ticket Management</h2>
            <p class="webseite-subtitle">Einheitliche cloudbasierte Verwaltung fuer Alle Tickets, E-Mail, Chat, WhatsApp, Telegram, Anrufbeantworter, Wiedervorlagen, System-Mails, Bot &amp; Freigaben, Umfragen, Rueckrufe, Unzugeordnet und Archiv. Quelle: ${esc(state.ticketsMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.ticketsMeta.syncedAt))}</p>
          </div>
        </div>

        <div class="um-filter-pills" style="margin-bottom:12px;flex-wrap:wrap;">
          <button type="button" class="um-filter-pill${state.activeSub === "alle" ? " active" : ""}" data-tm-sub="alle">Alle Tickets (${countAll})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "email" ? " active" : ""}" data-tm-sub="email">E-Mail</button>
          <button type="button" class="um-filter-pill${state.activeSub === "chat" ? " active" : ""}" data-tm-sub="chat">Chat</button>
          <button type="button" class="um-filter-pill${state.activeSub === "whatsapp" ? " active" : ""}" data-tm-sub="whatsapp">WhatsApp (${countWa})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "telegram" ? " active" : ""}" data-tm-sub="telegram">Telegram (${countTg})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "anruf" ? " active" : ""}" data-tm-sub="anruf">Anrufbeantworter (${vmStats.totalOpen})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "wiedervorlagen" ? " active" : ""}" data-tm-sub="wiedervorlagen">Wiedervorlagen (${Number(followStats.due || 0)} faellig)</button>
          <button type="button" class="um-filter-pill${state.activeSub === "systemmails" ? " active" : ""}" data-tm-sub="systemmails">System-Mails</button>
          <button type="button" class="um-filter-pill${state.activeSub === "bot" ? " active" : ""}" data-tm-sub="bot">Bot &amp; Freigaben (${pendingDrafts})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "umfragen" ? " active" : ""}" data-tm-sub="umfragen">Umfragen (${activeSurveys})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "rueckrufe" ? " active" : ""}" data-tm-sub="rueckrufe">Rueckrufe (${vmStats.callbacksDue})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "unzugeordnet" ? " active" : ""}" data-tm-sub="unzugeordnet">Unzugeordnet (${unassignedTickets.length})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "archiv" ? " active" : ""}" data-tm-sub="archiv">Archiv (${archivedTickets.length})</button>
          <button type="button" class="um-filter-pill${state.activeSub === "verbindungen" ? " active" : ""}" data-tm-sub="verbindungen">Kanaele verbinden</button>
        </div>

        <div id="fkTicketManagementBody"></div>
      </div>`;

    container.querySelectorAll("[data-tm-sub]").forEach(btn => {
      btn.onclick = () => {
        state.activeSub = btn.getAttribute("data-tm-sub") || "alle";
        renderTicketManagementView(container, ctx, state.activeSub);
      };
    });

    const body = container.querySelector("#fkTicketManagementBody");
    if (!body) return;

    // Vorhandene Module 1:1 wiederverwenden (keine Parallelsysteme, kein Funktionsverlust!)
    if (state.activeSub === "email" && global.FKUserManagement && typeof global.FKUserManagement.renderTickets === "function") {
      global.FKUserManagement.renderTickets(body, ctx, "email");
      return;
    }
    if (state.activeSub === "chat" && global.FKUserManagement && typeof global.FKUserManagement.renderTickets === "function") {
      global.FKUserManagement.renderTickets(body, ctx, "chat");
      return;
    }
    if (state.activeSub === "anruf" && global.FKVoicemail && typeof global.FKVoicemail.renderVoicemailView === "function") {
      global.FKVoicemail.renderVoicemailView(body, ctx);
      return;
    }
    if (state.activeSub === "rueckrufe" && global.FKVoicemail && typeof global.FKVoicemail.renderCallbacksSubView === "function") {
      global.FKVoicemail.renderCallbacksSubView(body, ctx);
      return;
    }
    if (state.activeSub === "wiedervorlagen" && global.FKStudioExtensions && typeof global.FKStudioExtensions.renderFollowUpsView === "function") {
      global.FKStudioExtensions.renderFollowUpsView(body, ctx);
      return;
    }
    if (state.activeSub === "systemmails" && global.FKStudioExtensions && typeof global.FKStudioExtensions.renderSystemMailsView === "function") {
      global.FKStudioExtensions.renderSystemMailsView(body, ctx);
      return;
    }

    if (state.activeSub === "unzugeordnet") {
      const actor = getActor(ctx);
      body.innerHTML = `
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>Unzugeordnete Tickets (${unassignedTickets.length})</h3>
            <span style="font-size:12px;color:#4b5563;">Quelle: ${esc(state.ticketsMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.ticketsMeta.syncedAt))}</span>
          </div>
          ${unassignedTickets.length ? `
            <div class="um-table-wrap">
              <table class="data-table">
                <thead><tr><th>Ticket</th><th>Medium</th><th>Kunde</th><th>Nachricht</th><th>Erstellt</th><th>Aktion</th></tr></thead>
                <tbody>
                  ${unassignedTickets.map(t => `
                    <tr>
                      <td><strong>${esc(t.ticketNumber || t.id)}</strong></td>
                      <td>${esc(mediumLabel(t.medium))}</td>
                      <td>${esc(t.customerName || "Unbekannt")}</td>
                      <td>${esc((t.lastMessage || "—").slice(0, 80))}</td>
                      <td>${esc(formatBerlinDateTime(t.createdAt))}</td>
                      <td style="white-space:nowrap;">
                        <button type="button" class="um-act-btn is-ok" data-unass-take="${esc(t.id)}">Ich uebernehme</button>
                        <button type="button" class="um-act-btn" data-open-unified-ticket="${esc(t.id)}">Oeffnen</button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="um-empty-state"><p>Alle offenen Tickets sind aktuell zugeordnet.</p></div>`}
        </div>`;
      body.querySelectorAll("[data-unass-take]").forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-unass-take");
          if (global.FKCloud && typeof global.FKCloud.updateUnifiedTicket === "function") {
            await global.FKCloud.updateUnifiedTicket(id, { assignedToUid: actor.staffUid, assignedToName: actor.staffName, status: "in_bearbeitung" });
          }
        };
      });
      body.querySelectorAll("[data-open-unified-ticket]").forEach(btn => {
        btn.onclick = () => {
          const found = state.tickets.find(t => t.id === btn.getAttribute("data-open-unified-ticket"));
          if (found) openTicketDetailModal(found, ctx);
        };
      });
      return;
    }

    if (state.activeSub === "archiv") {
      body.innerHTML = `
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>Archiv &amp; erledigte Tickets (${archivedTickets.length})</h3>
            <span style="font-size:12px;color:#4b5563;">Historischer Bestand (kein Live-Offen-Zaehler) · Quelle: ${esc(state.ticketsMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.ticketsMeta.syncedAt))}</span>
          </div>
          ${archivedTickets.length ? `
            <div class="um-table-wrap">
              <table class="data-table">
                <thead><tr><th>Ticket</th><th>Medium</th><th>Kunde</th><th>Status</th><th>Geaendert</th><th>Aktion</th></tr></thead>
                <tbody>
                  ${archivedTickets.map(t => `
                    <tr>
                      <td><strong>${esc(t.ticketNumber || t.id)}</strong></td>
                      <td>${esc(mediumLabel(t.medium))}</td>
                      <td>${esc(t.customerName || "Unbekannt")}</td>
                      <td>${esc(statusLabel(t.status))}</td>
                      <td>${esc(formatBerlinDateTime(t.updatedAt || t.createdAt))}</td>
                      <td><button type="button" class="um-act-btn" data-open-unified-ticket="${esc(t.id)}">Ansehen</button></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="um-empty-state"><p>Noch keine archivierten oder erledigten Tickets vorhanden.</p></div>`}
        </div>`;
      body.querySelectorAll("[data-open-unified-ticket]").forEach(btn => {
        btn.onclick = () => {
          const found = state.tickets.find(t => t.id === btn.getAttribute("data-open-unified-ticket"));
          if (found) openTicketDetailModal(found, ctx);
        };
      });
      return;
    }

    if (state.activeSub === "alle" || state.activeSub === "whatsapp" || state.activeSub === "telegram") {
      body.innerHTML = renderUnifiedTicketsTable(state.activeSub, ctx);
      body.querySelector("#fkTmStatusFilter")?.addEventListener("change", ev => {
        state.filterStatus = ev.target.value;
        renderTicketManagementView(container, ctx, state.activeSub);
      });
      body.querySelector("#fkTmSearchInp")?.addEventListener("input", ev => {
        state.filterSearch = ev.target.value;
        renderTicketManagementView(container, ctx, state.activeSub);
      });
      body.querySelector("#fkTmArchChk")?.addEventListener("change", ev => {
        state.showArchived = !!ev.target.checked;
        renderTicketManagementView(container, ctx, state.activeSub);
      });
      body.querySelector("#fkTmNewTestTicketBtn")?.addEventListener("click", () => {
        openNewTicketOrSimulateModal(ctx, state.activeSub === "alle" ? "chat" : state.activeSub);
      });
      body.querySelectorAll("[data-open-unified-ticket]").forEach(btn => {
        btn.onclick = () => {
          const found = state.tickets.find(t => t.id === btn.getAttribute("data-open-unified-ticket"));
          if (found) openTicketDetailModal(found, ctx);
        };
      });
      return;
    }

    if (state.activeSub === "verbindungen") {
      body.innerHTML = renderConnectionsTabHtml();
      body.querySelectorAll("[data-conn-sub]").forEach(btn => {
        btn.onclick = () => {
          state.connSubTab = btn.getAttribute("data-conn-sub") || "whatsapp";
          renderTicketManagementView(container, ctx, "verbindungen");
        };
      });

      // WhatsApp handlers
      body.querySelector("#fkWaSaveBtn")?.addEventListener("click", async () => {
        const fb = body.querySelector("#fkWaFeedback");
        const token = (body.querySelector("#fkWaToken").value || "").trim();
        const verify = (body.querySelector("#fkWaVerifyToken").value || "").trim();
        const templates = (body.querySelector("#fkWaTemplates").value || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const payload = {
          numberMode: body.querySelector("#fkWaNumberMode").value,
          phoneNumber: body.querySelector("#fkWaPhone").value.trim(),
          phoneNumberId: body.querySelector("#fkWaPhoneId").value.trim(),
          wabaId: body.querySelector("#fkWaWabaId").value.trim(),
          webhookUrl: body.querySelector("#fkWaWebhookUrl").value.trim(),
          approvedTemplates: templates
        };
        if (token) payload.accessToken = token;
        if (verify) payload.webhookSecret = verify;
        try {
          await global.FKCloud.saveChannelConnection("whatsapp", payload);
          if (fb) fb.textContent = "WhatsApp Business Konfiguration gespeichert (Schlüssel maskiert). Bitte Verbindung testen.";
        } catch (err) {
          if (fb) fb.textContent = "Speichern fehlgeschlagen: " + ((err && err.message) || err);
        }
      });

      body.querySelector("#fkWaTestBtn")?.addEventListener("click", async () => {
        const fb = body.querySelector("#fkWaFeedback");
        const wa = state.connections.whatsapp || {};
        const phoneId = (body.querySelector("#fkWaPhoneId").value || wa.phoneNumberId || "").trim();
        const token = (body.querySelector("#fkWaToken").value || wa.accessToken || "").trim();
        if (!phoneId || !token) {
          const errMsg = "Phone Number ID oder Meta Access Token fehlt – Status bleibt ehrlich OFFLINE (Einrichtung nötig).";
          await global.FKCloud.saveChannelConnection("whatsapp", { connected: false, status: "offline", lastCheckedAt: Date.now(), lastError: errMsg }).catch(() => {});
          if (fb) fb.textContent = errMsg;
          return;
        }
        try {
          const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (resp.ok) {
            await global.FKCloud.saveChannelConnection("whatsapp", { connected: true, status: "online", lastCheckedAt: Date.now(), lastError: "" });
            if (fb) fb.textContent = "Meta WhatsApp Business API erfolgreich erreicht (ONLINE).";
          } else {
            const errMsg = `Meta API HTTP ${resp.status} – Zugangsdaten/Freigabe prüfen.`;
            await global.FKCloud.saveChannelConnection("whatsapp", { connected: false, status: "offline", lastCheckedAt: Date.now(), lastError: errMsg });
            if (fb) fb.textContent = errMsg;
          }
        } catch (err) {
          const errMsg = "Meta API nicht erreichbar (Netzwerk/CORS oder fehlende Live-Freigabe): " + ((err && err.message) || err);
          await global.FKCloud.saveChannelConnection("whatsapp", { connected: false, status: "offline", lastCheckedAt: Date.now(), lastError: errMsg }).catch(() => {});
          if (fb) fb.textContent = errMsg;
        }
      });

      body.querySelector("#fkWaDisconnectBtn")?.addEventListener("click", async () => {
        await global.FKCloud.disconnectChannelConnection("whatsapp").catch(() => {});
      });

      // Telegram handlers
      body.querySelector("#fkTgSaveBtn")?.addEventListener("click", async () => {
        const fb = body.querySelector("#fkTgFeedback");
        const token = (body.querySelector("#fkTgToken").value || "").trim();
        const payload = {
          botUsername: body.querySelector("#fkTgUsername").value.trim(),
          webhookUrl: body.querySelector("#fkTgWebhookUrl").value.trim()
        };
        if (token) payload.botToken = token;
        try {
          await global.FKCloud.saveChannelConnection("telegram", payload);
          if (fb) fb.textContent = "Telegram Bot Konfiguration gespeichert (Token maskiert).";
        } catch (err) {
          if (fb) fb.textContent = "Speichern fehlgeschlagen: " + ((err && err.message) || err);
        }
      });

      body.querySelector("#fkTgTestBtn")?.addEventListener("click", async () => {
        const fb = body.querySelector("#fkTgFeedback");
        const tg = state.connections.telegram || {};
        const token = (body.querySelector("#fkTgToken").value || tg.botToken || "").trim();
        if (!token) {
          const errMsg = "BotFather-Token fehlt – Status bleibt ehrlich OFFLINE (Einrichtung nötig).";
          await global.FKCloud.saveChannelConnection("telegram", { connected: false, status: "offline", lastCheckedAt: Date.now(), lastError: errMsg }).catch(() => {});
          if (fb) fb.textContent = errMsg;
          return;
        }
        try {
          const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`);
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data && data.ok) {
            await global.FKCloud.saveChannelConnection("telegram", {
              connected: true,
              status: "online",
              botUsername: "@" + (data.result && data.result.username ? data.result.username : ""),
              lastCheckedAt: Date.now(),
              lastError: ""
            });
            if (fb) fb.textContent = `Telegram Bot aktiv: @${data.result.username} (ONLINE).`;
          } else {
            const errMsg = `Telegram API Fehler: ${(data && data.description) || resp.status}`;
            await global.FKCloud.saveChannelConnection("telegram", { connected: false, status: "offline", lastCheckedAt: Date.now(), lastError: errMsg });
            if (fb) fb.textContent = errMsg;
          }
        } catch (err) {
          const errMsg = "Telegram API nicht erreichbar: " + ((err && err.message) || err);
          await global.FKCloud.saveChannelConnection("telegram", { connected: false, status: "offline", lastCheckedAt: Date.now(), lastError: errMsg }).catch(() => {});
          if (fb) fb.textContent = errMsg;
        }
      });

      body.querySelector("#fkTgDisconnectBtn")?.addEventListener("click", async () => {
        await global.FKCloud.disconnectChannelConnection("telegram").catch(() => {});
      });
      return;
    }

    if (state.activeSub === "bot") {
      body.innerHTML = renderBotConfigTabHtml(ctx);
      body.querySelector("#fkBotSaveCfgBtn")?.addEventListener("click", async () => {
        const fb = body.querySelector("#fkBotCfgFeedback");
        try {
          await global.FKCloud.saveUnifiedBotConfig({
            enabled: !!body.querySelector("#fkBotEnabled").checked,
            greeting: body.querySelector("#fkBotGreeting").value.trim(),
            draftOutsideOfficeHours: !!body.querySelector("#fkBotDraftOutside").checked,
            officeStartHour: Number(body.querySelector("#fkBotStartH").value || 8),
            officeEndHour: Number(body.querySelector("#fkBotEndH").value || 20),
            emailAutoAckEnabled: !!body.querySelector("#fkBotEmailAck").checked,
            emailAutoAckText: body.querySelector("#fkBotAckText").value.trim()
          });
          if (fb) { fb.style.color = "#15803d"; fb.textContent = "Bot-Einstellungen in Cloud gespeichert."; }
        } catch (err) {
          if (fb) { fb.style.color = "#b91c1c"; fb.textContent = "Speichern fehlgeschlagen: " + ((err && err.message) || err); }
        }
      });
      body.querySelector("#fkBotDomainGuideBtn")?.addEventListener("click", () => {
        if (global.FKStudioExtensions && typeof global.FKStudioExtensions.openDomainSetupGuideModal === "function") {
          global.FKStudioExtensions.openDomainSetupGuideModal();
        }
      });
      body.querySelectorAll("[data-draft-approve]").forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-draft-approve");
          const ta = body.querySelector(`[data-draft-text="${id}"]`);
          await global.FKCloud.resolveBotDraft(id, "approved", getActor(ctx).staffName, ta ? ta.value : "");
        };
      });
      body.querySelectorAll("[data-draft-reject]").forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-draft-reject");
          await global.FKCloud.resolveBotDraft(id, "rejected", getActor(ctx).staffName, "");
        };
      });
      return;
    }

    if (state.activeSub === "umfragen") {
      body.innerHTML = renderSurveysTabHtml(ctx);
      body.querySelector("#fkSurvCreateBtn")?.addEventListener("click", async () => {
        const fb = body.querySelector("#fkSurvFeedback");
        const question = body.querySelector("#fkSurvQuestion").value.trim();
        const options = body.querySelector("#fkSurvOptions").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const days = Math.max(1, Number(body.querySelector("#fkSurvDays").value || 7));
        const channels = [];
        if (body.querySelector("#fkSurvChApp").checked) channels.push("app");
        if (body.querySelector("#fkSurvChWa").checked) channels.push("whatsapp");
        if (body.querySelector("#fkSurvChTg").checked) channels.push("telegram");
        try {
          await global.FKCloud.createBotSurvey({
            question,
            options,
            targetAudience: body.querySelector("#fkSurvAudience").value,
            anonymous: !!body.querySelector("#fkSurvAnon").checked,
            showResultsToParticipants: !!body.querySelector("#fkSurvShowRes").checked,
            allowVoteChange: !!body.querySelector("#fkSurvAllowChg").checked,
            channels,
            expiresAt: Date.now() + days * 24 * 60 * 60 * 1000,
            createdBy: getActor(ctx).staffName
          });
          if (fb) { fb.style.color = "#15803d"; fb.textContent = "Umfrage gestartet und live für App, WhatsApp & Telegram veröffentlicht."; }
        } catch (err) {
          if (fb) { fb.style.color = "#b91c1c"; fb.textContent = "Fehler: " + ((err && err.message) || err); }
        }
      });
      body.querySelectorAll("[data-survey-vote]").forEach(btn => {
        btn.onclick = async () => {
          const surveyId = btn.getAttribute("data-survey-vote");
          const optionId = btn.getAttribute("data-option-id");
          const actor = getActor(ctx);
          try {
            await global.FKCloud.castBotSurveyVote({
              surveyId,
              voterUid: actor.staffUid || "admin_preview",
              voterName: actor.staffName,
              optionId,
              medium: "webtool"
            });
          } catch (err) {
            alert((err && err.message) || err);
          }
        };
      });
      body.querySelectorAll("[data-surv-csv]").forEach(btn => {
        btn.onclick = () => {
          const s = state.surveys.find(x => x.id === btn.getAttribute("data-surv-csv"));
          if (!s || !global.FKUnifiedBot) return;
          const csv = global.FKUnifiedBot.exportSurveyToCsv(s);
          const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `umfrage_${s.id.slice(0, 8)}.csv`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };
      });
      body.querySelectorAll("[data-surv-close]").forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-surv-close");
          await global.FKCloud.closeBotSurvey(id, getActor(ctx).staffName);
        };
      });
    }
  }

  global.FKTicketBotHub = {
    startListeners,
    stopListeners,
    renderTicketManagementView,
    openTicketDetailModal,
    getConnections: () => Object.assign({}, state.connections || {}),
    getTicketStats: () => ({
      total: state.tickets.length,
      open: state.tickets.filter(t => !t.archived && t.status !== "erledigt").length,
      source: state.ticketsMeta.source,
      syncedAt: state.ticketsMeta.syncedAt,
      error: state.ticketsMeta.error || ""
    })
  };
})(window);
