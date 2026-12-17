<#
.SYNOPSIS
    Automatischer Desktop-Layout- & Überlappungstest für WebToolFK (app/index.html).
    Stellt dauerhaft sicher, dass keine Ansicht über die roten Trennlinien (oben/unten)
    oder ins rechte Menü ragt, #studioSubNav niemals #contentArea überlappt und
    alle zu hohen Inhalte sauber vertikal scrollbar sind.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\check-webtool-layout.ps1
#>

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$appRoot = Join-Path $repoRoot "app"
$port = 18769
$cdpPort = 9237
$edgeExe = @(
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $edgeExe) {
    Write-Error "Kein Chromium-Browser (Edge/Chrome) für den Layout-Test gefunden."
    exit 2
}

$profileDir = Join-Path $env:TEMP ("webtoolfk_layout_check_" + [Guid]::NewGuid().ToString("N"))

# Lokalen HTTP-Server auf Random/Fix-Port starten
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$port/")
$listener.Start()

$rs = [runspacefactory]::CreateRunspace()
$rs.Open()
$ps = [powershell]::Create()
$ps.Runspace = $rs
$null = $ps.AddScript({
    param($l, $root)
    $mime = @{
        ".html" = "text/html; charset=utf-8"
        ".css"  = "text/css; charset=utf-8"
        ".js"   = "application/javascript; charset=utf-8"
        ".png"  = "image/png"
        ".jpg"  = "image/jpeg"
        ".jpeg" = "image/jpeg"
        ".svg"  = "image/svg+xml"
    }
    try {
        while ($l.IsListening) {
            $ctx = $l.GetContext()
            $rel = $ctx.Request.Url.AbsolutePath.TrimStart('/')
            if ([string]::IsNullOrEmpty($rel)) { $rel = "index.html" }
            $full = Join-Path $root ($rel -replace '/', '\')
            if (Test-Path $full -PathType Leaf) {
                $ext = [System.IO.Path]::GetExtension($full).ToLower()
                $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { "application/octet-stream" }
                $bytes = [System.IO.File]::ReadAllBytes($full)
                $ctx.Response.ContentLength64 = $bytes.Length
                $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
            } else {
                $ctx.Response.StatusCode = 404
            }
            $ctx.Response.Close()
        }
    } catch {}
}).AddArgument($listener).AddArgument($appRoot)
$null = $ps.BeginInvoke()

$edgeProc = Start-Process -FilePath $edgeExe -ArgumentList @(
    "--headless=new",
    "--remote-debugging-port=$cdpPort",
    "--user-data-dir=$profileDir",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--disable-extensions",
    "about:blank"
) -PassThru -WindowStyle Hidden

$ws = $null
$script:msgId = 0

function Send-Cdp($wsObj, $method, $params) {
    $script:msgId++
    $id = $script:msgId
    $payload = @{ id = $id; method = $method; params = $params } | ConvertTo-Json -Depth 10 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
    $seg = New-Object System.ArraySegment[byte](,$bytes)
    $wsObj.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()

    $buf = New-Object byte[] 65536
    while ($true) {
        $ms = New-Object System.IO.MemoryStream
        do {
            $rseg = New-Object System.ArraySegment[byte](,$buf)
            $res = $wsObj.ReceiveAsync($rseg, [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()
            $ms.Write($buf, 0, $res.Count)
        } while (-not $res.EndOfMessage)
        $txt = [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
        $ms.Dispose()
        $obj = $txt | ConvertFrom-Json
        if ($obj.id -eq $id) { return $obj }
    }
}

$checkJs = @'
(function() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const issues = [];
  const stage = document.getElementById('homeMainStage');
  const ca = document.getElementById('contentArea');
  const ph = document.getElementById('mainContentPlaceholder');
  const sn = document.getElementById('studioSubNav');
  const rm = document.getElementById('rightMenu');

  function vis(el) {
    if (!el) return false;
    let c = el;
    while (c && c.nodeType === 1) {
      const s = getComputedStyle(c);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < 0.05) return false;
      c = c.parentElement;
    }
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  // 1. Stage-Grenzen (102px oben, 102px unten, 252px rechts)
  if (vis(stage)) {
    const stR = stage.getBoundingClientRect();
    const stS = getComputedStyle(stage);
    if (stR.top < 100 || stR.bottom > vh - 100) {
      issues.push(`STAGE_OUT_OF_LINES: top=${Math.round(stR.top)}, bottom=${Math.round(stR.bottom)}, vh=${vh}`);
    }
    if (stS.overflow !== 'hidden' && stS.overflowY !== 'hidden') {
      issues.push(`STAGE_NOT_CLIPPED: overflow=${stS.overflow}`);
    }
  }

  // 2. Sub-Nav darf niemals contentArea überlappen
  if (vis(sn) && vis(ca)) {
    const sr = sn.getBoundingClientRect(), cr = ca.getBoundingClientRect();
    if (sr.bottom > cr.top + 1) {
      issues.push(`SUBNAV_OVERLAP: subNav.bottom=${Math.round(sr.bottom)} > contentArea.top=${Math.round(cr.top)}`);
    }
    const tabs = sn.querySelector('.sub-tabs');
    const refBtn = sn.querySelector('.refresh-container');
    if (tabs && refBtn) {
      const tr = tabs.getBoundingClientRect(), rr = refBtn.getBoundingClientRect();
      if (tr.right > rr.left + 2 && tr.bottom > rr.top + 2 && tr.top < rr.bottom - 2) {
        issues.push(`SUBTABS_COLLIDE_REFRESH`);
      }
    }
  }

  // 3. contentArea: kein Überstand über rote Linien & scrollbar bei Überhöhe
  if (vis(ca)) {
    const cr = ca.getBoundingClientRect();
    const cs = getComputedStyle(ca);
    const caScrollableY = /(auto|scroll)/.test(cs.overflowY);
    const caScrollableX = /(auto|scroll)/.test(cs.overflowX);

    if (cr.top < 100) issues.push(`CA_ABOVE_TOP_LINE: top=${Math.round(cr.top)}`);
    if (cr.bottom > vh - 100) issues.push(`CA_BELOW_BOTTOM_LINE: bottom=${Math.round(cr.bottom)}, limit=${vh - 100}`);

    const child = ph && ph.firstElementChild ? ph.firstElementChild : ph;
    if (child && vis(child)) {
      const hr = child.getBoundingClientRect();
      const chs = getComputedStyle(child);
      const childScrollY = /(auto|scroll)/.test(chs.overflowY);

      // Prüfe ob Inhalt nach oben abgeschnitten wird (klassisches align-items:center Problem)
      if (hr.top < cr.top - 2) {
        issues.push(`SPILL_TOP: child.top=${Math.round(hr.top)} < ca.top=${Math.round(cr.top)}`);
      }
      if (hr.bottom > cr.bottom + 2 && !caScrollableY) {
        issues.push(`SPILL_BOTTOM_NOSCROLL: child.bottom=${Math.round(hr.bottom)} > ca.bottom=${Math.round(cr.bottom)} (overflowY=${cs.overflowY})`);
      }
      if (ca.scrollHeight > ca.clientHeight + 4) {
        if (!caScrollableY) {
          issues.push(`CONTENT_NOT_SCROLLABLE_Y: scrollH=${ca.scrollHeight} > clientH=${ca.clientHeight} (overflowY=${cs.overflowY})`);
        } else {
          const prevScroll = ca.scrollTop;
          ca.scrollTop = ca.scrollHeight;
          const stScrollR = stage ? stage.getBoundingClientRect() : null;
          const caScrollR = ca.getBoundingClientRect();
          if (stScrollR && (stScrollR.top < 100 || stScrollR.bottom > vh - 100)) {
            issues.push(`STAGE_OUT_OF_LINES_ON_SCROLL: top=${Math.round(stScrollR.top)}, bottom=${Math.round(stScrollR.bottom)}, vh=${vh}`);
          }
          if (caScrollR.top < 100 || caScrollR.bottom > vh - 100) {
            issues.push(`CA_OUT_OF_LINES_ON_SCROLL: top=${Math.round(caScrollR.top)}, bottom=${Math.round(caScrollR.bottom)}, vh=${vh}`);
          }
          ca.scrollTop = prevScroll;
        }
      }
      if (ca.scrollWidth > ca.clientWidth + 6 && !caScrollableX && cs.overflowX !== 'hidden') {
        issues.push(`CONTENT_OVERFLOW_X: scrollW=${ca.scrollWidth} > clientW=${ca.clientWidth}`);
      }
      if (child.scrollHeight > child.clientHeight + 6 && !childScrollY && !caScrollableY) {
        // Nur melden, wenn kein innerer Scroll-Container (z.B. wb-workspace / ac-editor-shell / table-scroll-wrapper) vorliegt
        const hasInternalScroll = !!child.querySelector('.table-scroll-wrapper, .user-grid, .wb-workspace, .ac-workspace, .wb-sidebar, .ac-cat-list');
        if (!hasInternalScroll) {
          issues.push(`INNER_NOT_SCROLLABLE_Y: ${child.className || child.tagName} scrollH=${child.scrollHeight} > clientH=${child.clientHeight}`);
        }
      }
    }
  }

  // 4. Modals (#umMailConnectWrap, #umMailHelpPanel & .um-modal-backdrop) strikt innerhalb der roten Trennlinien & Scroll-Prüfung
  const mailWrap = document.getElementById('umMailConnectWrap');
  const mailModal = document.getElementById('umMailConnectModal');
  const mailBody = document.getElementById('umMailConnectBody');
  const helpPanel = document.getElementById('umMailHelpPanel');
  const helpBody = document.getElementById('umMailHelpBody');
  if (window._expectUmMailModal && !vis(mailWrap)) {
    issues.push('MAIL_MODAL_NOT_OPEN');
  }
  if (window._expectUmMailHelpPanel && !vis(helpPanel)) {
    issues.push('MAIL_HELP_PANEL_NOT_OPEN');
  }
  if (vis(mailWrap)) {
    const wr = mailWrap.getBoundingClientRect();
    if (wr.top < 100 || wr.bottom > vh - 100 || wr.left < -1 || wr.right > vw - 250) {
      issues.push(`MAIL_SCRIM_OUT_OF_LINES: top=${Math.round(wr.top)}, bottom=${Math.round(wr.bottom)}, right=${Math.round(wr.right)}, vw=${vw}, vh=${vh}`);
    }
    if (vis(mailModal)) {
      const mr = mailModal.getBoundingClientRect();
      if (mr.top < 102 || mr.bottom > vh - 102 || mr.left < 0 || mr.right > vw - 252) {
        issues.push(`MAIL_MODAL_OUT_OF_LINES: top=${Math.round(mr.top)}, bottom=${Math.round(mr.bottom)}, right=${Math.round(mr.right)}, vw=${vw}, vh=${vh}`);
      }
      if (vis(helpPanel)) {
        const hr = helpPanel.getBoundingClientRect();
        if (hr.top < 102 || hr.bottom > vh - 102 || hr.left < 0 || hr.right > vw - 252) {
          issues.push(`MAIL_HELP_OUT_OF_LINES: top=${Math.round(hr.top)}, bottom=${Math.round(hr.bottom)}, right=${Math.round(hr.right)}, vw=${vw}, vh=${vh}`);
        }
        if (hr.left < mr.right - 1) {
          issues.push(`MAIL_HELP_OVERLAPS_MODAL: help.left=${Math.round(hr.left)} < modal.right=${Math.round(mr.right)}`);
        }
        if (helpBody) {
          const hbs = getComputedStyle(helpBody);
          if (helpBody.scrollHeight > helpBody.clientHeight + 2 && !/(auto|scroll)/.test(hbs.overflowY)) {
            issues.push(`MAIL_HELP_BODY_NOT_SCROLLABLE: scrollH=${helpBody.scrollHeight} > clientH=${helpBody.clientHeight}`);
          }
          const prevHs = helpBody.scrollTop;
          helpBody.scrollTop = helpBody.scrollHeight;
          const hrAfter = helpPanel.getBoundingClientRect();
          if (hrAfter.top < 102 || hrAfter.bottom > vh - 102 || hrAfter.left < 0 || hrAfter.right > vw - 252) {
            issues.push(`MAIL_HELP_OUT_OF_LINES_AFTER_SCROLL: top=${Math.round(hrAfter.top)}, bottom=${Math.round(hrAfter.bottom)}, right=${Math.round(hrAfter.right)}`);
          }
          helpBody.scrollTop = prevHs;
        }
      }
      if (mailBody) {
        const mbs = getComputedStyle(mailBody);
        if (mailBody.scrollHeight > mailBody.clientHeight + 2 && !/(auto|scroll)/.test(mbs.overflowY)) {
          issues.push(`MAIL_MODAL_BODY_NOT_SCROLLABLE: scrollH=${mailBody.scrollHeight} > clientH=${mailBody.clientHeight}`);
        }
        const prevBodyScroll = mailBody.scrollTop;
        const prevCaScroll = ca ? ca.scrollTop : 0;
        mailBody.scrollTop = mailBody.scrollHeight;
        if (ca) ca.scrollTop = ca.scrollHeight;
        const mrAfter = mailModal.getBoundingClientRect();
        if (mrAfter.top < 102 || mrAfter.bottom > vh - 102 || mrAfter.left < 0 || mrAfter.right > vw - 252) {
          issues.push(`MAIL_MODAL_OUT_OF_LINES_AFTER_SCROLL: top=${Math.round(mrAfter.top)}, bottom=${Math.round(mrAfter.bottom)}, right=${Math.round(mrAfter.right)}, vw=${vw}, vh=${vh}`);
        }
        if (vis(helpPanel)) {
          const hrAfter2 = helpPanel.getBoundingClientRect();
          if (hrAfter2.top < 102 || hrAfter2.bottom > vh - 102 || hrAfter2.left < 0 || hrAfter2.right > vw - 252) {
            issues.push(`MAIL_HELP_OUT_OF_LINES_AFTER_MODAL_SCROLL: top=${Math.round(hrAfter2.top)}, bottom=${Math.round(hrAfter2.bottom)}, right=${Math.round(hrAfter2.right)}`);
          }
        }
        mailBody.scrollTop = prevBodyScroll;
        if (ca) ca.scrollTop = prevCaScroll;
      }
    }
  }
  document.querySelectorAll('.um-modal-backdrop').forEach(bd => {
    if (!vis(bd)) return;
    const br = bd.getBoundingClientRect();
    if (br.top < 100 || br.bottom > vh - 100 || br.left < -1 || br.right > vw - 250) {
      issues.push(`UM_MODAL_BACKDROP_OUT_OF_LINES: top=${Math.round(br.top)}, bottom=${Math.round(br.bottom)}, right=${Math.round(br.right)}, vw=${vw}, vh=${vh}`);
    }
    const sh = bd.querySelector('.um-modal-sheet');
    if (vis(sh)) {
      const sr = sh.getBoundingClientRect();
      if (sr.top < 102 || sr.bottom > vh - 102 || sr.left < 0 || sr.right > vw - 252) {
        issues.push(`UM_MODAL_SHEET_OUT_OF_LINES: top=${Math.round(sr.top)}, bottom=${Math.round(sr.bottom)}, right=${Math.round(sr.right)}, vw=${vw}, vh=${vh}`);
      }
    }
  });

  // 5. Rechtes Menü scrollbar
  if (vis(rm)) {
    const rs = getComputedStyle(rm);
    if (!/(auto|scroll)/.test(rs.overflowY)) {
      issues.push(`RIGHT_MENU_MISSING_OVERFLOW_Y`);
    }
  }

  return JSON.stringify(issues);
})();
'@

$failedCount = 0

try {
    $target = $null
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 300
        try {
            $tabs = Invoke-RestMethod -Uri "http://127.0.0.1:$cdpPort/json"
            $target = $tabs | Where-Object { $_.type -eq "page" } | Select-Object -First 1
            if ($target) { break }
        } catch {}
    }
    if (-not $target) { throw "Edge CDP nicht erreichbar" }

    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    $ws.ConnectAsync([Uri]$target.webSocketDebuggerUrl, [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()
    $null = Send-Cdp $ws "Page.enable" @{}
    $null = Send-Cdp $ws "Runtime.enable" @{}

    $null = Send-Cdp $ws "Emulation.setDeviceMetricsOverride" @{ width = 1440; height = 900; deviceScaleFactor = 1; mobile = $false }
    $null = Send-Cdp $ws "Page.navigate" @{ url = "http://127.0.0.1:$port/index.html" }
    Start-Sleep -Milliseconds 1200
    $null = Send-Cdp $ws "Runtime.evaluate" @{ expression = "window.alert=()=>{}; window.confirm=()=>true; localStorage.clear(); document.documentElement.classList.add('dark-mode'); document.body.classList.add('dark-mode'); enterWebToolDashboard({uid:'test',view_username:'Admin',isAdmin:true,profilePicUrl:''},'Admin');"; returnByValue = $true }
    Start-Sleep -Milliseconds 400

    # E-Mail-Assistent UX-Check: Exklusive Einzelauswahl & Cursor exakt vor @
    $null = Send-Cdp $ws "Runtime.evaluate" @{ expression = 'selectPlatform("nutzer"); showView("nutzer-email");'; returnByValue = $true }
    Start-Sleep -Milliseconds 220
    $null = Send-Cdp $ws "Runtime.evaluate" @{ expression = 'document.getElementById("umMailConnectOpenBtn")?.click();'; returnByValue = $true }
    Start-Sleep -Milliseconds 260
    $uxJs = @'
(function() {
  const errs = [];
  const addr = document.getElementById('umMailAddr');
  const search = document.getElementById('umMailProviderSearch');
  const results = document.getElementById('umMailProviderResults');
  const pickedExtra = document.getElementById('umMailPickedExtra');
  const customBtn = document.getElementById('umMailCustomProviderBtn');
  if (!addr) return JSON.stringify(['NO_ADDR_INPUT']);

  // Ausgangszustand unabhängig von eventuell gespeicherter Cloud-Konfiguration leeren
  addr.value = '';
  const cidReset = document.getElementById('umMailClientId');
  if (cidReset) cidReset.value = '';

  // 1. Top-6 WEB.DE auswählen -> @web.de, Cursor exakt auf Position 0 vor @
  document.querySelector('[data-um-prov-pick="webde"]')?.click();
  if (addr.value !== '@web.de') errs.push(`STEP1_ADDR=${addr.value}`);
  if (addr.selectionStart !== 0 || addr.selectionEnd !== 0) errs.push(`STEP1_CARET=${addr.selectionStart},${addr.selectionEnd}`);
  if (document.querySelectorAll('#umMailTop6Grid .um-mail-provider-card.is-selected').length !== 1) errs.push('STEP1_TOP6_COUNT');

  // 2. Top-7..100 T-Online über Suche wählen -> Top-6-Auswahl gelöscht, Ergebnisse zu, Cursor vor @
  if (search) {
    search.focus();
    search.value = 'tonline';
    search.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.querySelector('#umMailProviderResults [data-um-prov-pick="tonline"]')?.click();
  if (document.querySelectorAll('#umMailTop6Grid .um-mail-provider-card.is-selected').length !== 0) errs.push('STEP2_TOP6_NOT_CLEARED');
  if (!pickedExtra || getComputedStyle(pickedExtra).display === 'none') errs.push('STEP2_PICKED_EXTRA_HIDDEN');
  if (results && getComputedStyle(results).display !== 'none') errs.push('STEP2_RESULTS_STILL_OPEN');
  if (addr.value !== '@t-online.de') errs.push(`STEP2_ADDR=${addr.value}`);
  if (addr.selectionStart !== 0 || addr.selectionEnd !== 0) errs.push(`STEP2_CARET=${addr.selectionStart},${addr.selectionEnd}`);

  // 3. Name "service" vor @ + Wechsel auf GMX + Domain-Chip @gmx.net -> Cursor exakt bei Index 7 vor @
  addr.value = 'service@t-online.de';
  document.querySelector('#umMailTop6Grid [data-um-prov-pick="gmx"]')?.click();
  document.querySelector('[data-um-dom-chip="gmx.net"]')?.click();
  if (addr.value !== 'service@gmx.net') errs.push(`STEP3_ADDR=${addr.value}`);
  if (addr.selectionStart !== 7 || addr.selectionEnd !== 7) errs.push(`STEP3_CARET=${addr.selectionStart},${addr.selectionEnd}`);
  if (pickedExtra && getComputedStyle(pickedExtra).display !== 'none') errs.push('STEP3_PICKED_EXTRA_STILL_SHOWN');
  if (document.querySelectorAll('#umMailTop6Grid .um-mail-provider-card.is-selected').length !== 1) errs.push('STEP3_TOP6_COUNT');

  // 4. Eigene Domain / Manuell -> Top-6 geleert, Button aktiv
  customBtn?.click();
  if (document.querySelectorAll('#umMailTop6Grid .um-mail-provider-card.is-selected').length !== 0) errs.push('STEP4_TOP6_NOT_CLEARED');
  if (!customBtn?.classList.contains('is-active')) errs.push('STEP4_CUSTOM_NOT_ACTIVE');

  // 5. Bidirektionale Endungs-Synchronisation: WEB.DE + Passwort-Hilfe -> info@gmail.com -> kontakt@gmx.de -> team@eigenesstudio.de
  document.querySelector('#umMailTop6Grid [data-um-prov-pick="webde"]')?.click();
  document.querySelector('[data-um-help-field="password"]')?.click();
  addr.value = 'info@gmail.com';
  addr.dispatchEvent(new Event('input', { bubbles: true }));
  if (!document.querySelector('[data-um-prov-pick="gmail"]')?.classList.contains('is-selected')) errs.push('STEP5_GMAIL_NOT_SYNCED');
  if (document.querySelector('[data-um-prov-pick="webde"]')?.classList.contains('is-selected')) errs.push('STEP5_WEBDE_STILL_SELECTED');
  if (getComputedStyle(document.getElementById('umMailGoogleOAuthBox')).display === 'none') errs.push('STEP5_OAUTH_HIDDEN');
  if (getComputedStyle(document.getElementById('umMailPasswordWrap')).display !== 'none') errs.push('STEP5_PW_STILL_SHOWN');
  if (!document.querySelector('.um-mail-help-what')?.textContent.includes('OAuth')) errs.push('STEP5_HELP_NOT_REMAPPED');

  addr.value = 'kontakt@gmx.de';
  addr.dispatchEvent(new Event('input', { bubbles: true }));
  if (!document.querySelector('[data-um-prov-pick="gmx"]')?.classList.contains('is-selected')) errs.push('STEP6_GMX_NOT_SYNCED');
  if (document.getElementById('umMailSmtpPort')?.value !== '587') errs.push('STEP6_GMX_PORT=' + document.getElementById('umMailSmtpPort')?.value);
  if (getComputedStyle(document.getElementById('umMailPasswordWrap')).display === 'none') errs.push('STEP6_PW_HIDDEN');
  if (document.getElementById('umMailHelpTitle')?.textContent !== 'Passwort / App-Passwort') errs.push('STEP6_HELP_TITLE=' + document.getElementById('umMailHelpTitle')?.textContent);

  addr.value = 'team@eigenesstudio.de';
  addr.dispatchEvent(new Event('input', { bubbles: true }));
  if (document.querySelectorAll('#umMailTop6Grid .um-mail-provider-card.is-selected').length !== 0) errs.push('STEP7_CUSTOM_TOP6_STILL_SELECTED');
  if (!customBtn?.classList.contains('is-active')) errs.push('STEP7_CUSTOM_NOT_ACTIVE');

  // 8. Google OAuth Fehlerdiagnose + .um-mail-msg Box (kein kahles "Bad Request")
  document.querySelector('#umMailTop6Grid [data-um-prov-pick="gmail"]')?.click();
  const oauthDiag = window.FKCloud?.formatGoogleOAuthError?.(400, { error: 'redirect_uri_mismatch', error_description: 'Bad Request' }, 'authorization_code') || '';
  if (!oauthDiag.includes(window.location.origin)) errs.push('STEP8_OAUTH_DIAG=' + oauthDiag);
  const msgEl = document.getElementById('umMailMsg');
  if (msgEl) {
    msgEl.className = 'um-mail-msg is-error';
    msgEl.textContent = oauthDiag;
    if (getComputedStyle(msgEl).display === 'none') errs.push('STEP8_MSG_HIDDEN');
    msgEl.className = 'um-mail-msg';
    msgEl.textContent = '';
  }

  // 9. Fehlercodes-Button & Karten im #umMailHelpPanel prüfen
  const errBtn = document.getElementById('umMailErrorCodesBtn');
  if (!errBtn) {
    errs.push('STEP9_NO_ERR_BTN');
  } else {
    errBtn.click();
    const cards = document.querySelectorAll('#umMailHelpBody .um-mail-err-card');
    if (cards.length !== 7) errs.push('STEP9_ERR_CARD_COUNT=' + cards.length);
    if (document.getElementById('umMailHelpTitle')?.textContent !== 'Häufige Fehlercodes & Lösungen') {
      errs.push('STEP9_ERR_HELP_TITLE=' + document.getElementById('umMailHelpTitle')?.textContent);
    }
    const matched401 = window.FKEmailProviders?.matchErrorCodeId?.('Fehler 401: invalid_client · flowName=GeneralOAuthFlow');
    if (matched401 !== '401_client') errs.push('STEP9_MATCH_401=' + matched401);
    document.getElementById('umMailHelpCloseBtn')?.click();
  }

  // 10. Button-Reihenfolge im E-Mail-Management prüfen
  const toolbarBtns = Array.from(document.querySelectorAll('#umMailToolbarBtns button')).map(b => b.textContent.trim());
  const expectedOrder = [
    'E-Mail-Tickets laden (Cloud)',
    'E-Mail-Konto verbinden (Cloud)',
    'E-Mail-Konto verbinden (Lokal)',
    'E-Mail-Tickets laden (Lokal)'
  ];
  if (JSON.stringify(toolbarBtns) !== JSON.stringify(expectedOrder)) {
    errs.push('STEP10_BTN_ORDER=' + toolbarBtns.join(' | '));
  }

  // 11. „Wiedervorlagen“ über dem zweiten grauen Trennstrich prüfen
  const outboxEl = document.querySelector('[data-um-mail-cat="outbox"]');
  const dividers = document.querySelectorAll('#umMailGridWrap .um-ticket-divider');
  if (!outboxEl || !(outboxEl.textContent || '').includes('Wiedervorlagen')) {
    errs.push('STEP11_NO_WIEDERVORLAGEN');
  } else if (dividers.length < 2) {
    errs.push('STEP11_DIVIDER_COUNT=' + dividers.length);
  } else if (!(outboxEl.compareDocumentPosition(dividers[1]) & Node.DOCUMENT_POSITION_FOLLOWING)) {
    errs.push('STEP11_WIEDERVORLAGEN_NOT_ABOVE_DIVIDER');
  }

  return JSON.stringify(errs);
})();
'@
    $uxRes = Send-Cdp $ws "Runtime.evaluate" @{ expression = $uxJs; returnByValue = $true }
    $uxErrs = $uxRes.result.result.value | ConvertFrom-Json
    if ($uxErrs.Count -gt 0) {
        $failedCount++
        Write-Host "FAIL: E-Mail-Assistent UX-Check ($($uxErrs -join ' | '))"
    } else {
        Write-Host "OK:   E-Mail-Assistent UX-Check (Exklusiv-Auswahl & Cursor vor @)"
    }
    $null = Send-Cdp $ws "Runtime.evaluate" @{ expression = 'showView("home");'; returnByValue = $true }
    Start-Sleep -Milliseconds 150

    $views = @(
        @{ name = "Home Startscreen"; js = 'showView("home");' },
        @{ name = "Dashboard"; js = 'selectPlatform("webapp"); showView("dashboard");' },
        @{ name = "Daten Zusammenfassung"; js = 'showView("daten");' },
        @{ name = "Studios -> Check-Ins"; js = 'showView("studios");' },
        @{ name = "Studios -> Kurse"; js = 'showView("studios"); document.querySelector(".sub-tab[data-sub=kurse]").click();' },
        @{ name = "Studios -> Mitarbeiter"; js = 'showView("studios"); document.querySelector(".sub-tab[data-sub=mitarbeiter]").click();' },
        @{ name = "Studios -> Mitglieder"; js = 'showView("studios"); document.querySelector(".sub-tab[data-sub=mitglieder]").click();' },
        @{ name = "Studios -> Service Anfragen"; js = 'showView("studios"); document.querySelector(".sub-tab[data-sub=service]").click();' },
        @{ name = "Studios -> Service Chats"; js = 'showView("studios"); document.querySelector(".sub-tab[data-sub=chats]").click();' },
        @{ name = "Verträge verwalten"; js = 'showView("vertraege");' },
        @{ name = "Bankverbindung"; js = 'showView("bankverbindung");' },
        @{ name = "Webseite -> Daten"; js = 'selectPlatform("webseite"); showView("webseite-daten");' },
        @{ name = "Webseite -> Vorschau"; js = 'showView("webseite-vorschau");' },
        @{ name = "Webseite -> Planer"; js = 'showView("webseite-planer");' },
        @{ name = "Inhalte -> Daten"; js = 'selectPlatform("inhalte"); showView("inhalte-daten");' },
        @{ name = "Inhalte -> App & WebApp Editor"; js = 'showView("inhalte-editor");' },
        @{ name = "Inhalte -> Webseite Editor"; js = 'showView("inhalte-webseite");' },
        @{ name = "Inhalte -> Cloud"; js = 'showView("inhalte-cloud");' },
        @{ name = "Android -> Daten"; js = 'window._expectUmMailModal = false; window._expectUmMailHelpPanel = false; selectPlatform("android"); showView("android-daten");' },
        @{ name = "Android -> Build"; js = 'window._expectUmMailModal = false; window._expectUmMailHelpPanel = false; showView("android-build");' },
        @{ name = "Nutzer -> Übersicht"; js = 'window._expectUmMailModal = false; window._expectUmMailHelpPanel = false; selectPlatform("nutzer"); showView("nutzer-uebersicht");' },
        @{ name = "Nutzer -> E-Mail-Management"; js = 'window._expectUmMailModal = false; window._expectUmMailHelpPanel = false; selectPlatform("nutzer"); showView("nutzer-email");' },
        @{ name = "Nutzer -> E-Mail-Konto verbinden (Modal)"; js = 'window._expectUmMailModal = true; window._expectUmMailHelpPanel = false; selectPlatform("nutzer"); showView("nutzer-email"); setTimeout(() => { document.getElementById("umMailConnectOpenBtn")?.click(); }, 60);' },
        @{ name = "Nutzer -> E-Mail-Konto verbinden (WEB.DE + Suche)"; js = 'window._expectUmMailModal = true; window._expectUmMailHelpPanel = false; selectPlatform("nutzer"); showView("nutzer-email"); setTimeout(() => { document.getElementById("umMailConnectOpenBtn")?.click(); setTimeout(() => { document.querySelector("[data-um-prov-pick=\"webde\"]")?.click(); const s = document.getElementById("umMailProviderSearch"); if (s) { s.focus(); s.value = "tonline"; s.dispatchEvent(new Event("input")); } }, 40); }, 60);' },
        @{ name = "Nutzer -> E-Mail-Konto verbinden (Gmail + i-Hilfe)"; js = 'window._expectUmMailModal = true; window._expectUmMailHelpPanel = true; selectPlatform("nutzer"); showView("nutzer-email"); setTimeout(() => { document.getElementById("umMailConnectOpenBtn")?.click(); setTimeout(() => { document.querySelector("[data-um-prov-pick=\"gmail\"]")?.click(); setTimeout(() => { document.querySelector("[data-um-help-field=\"clientId\"]")?.click(); }, 40); }, 40); }, 60);' },
        @{ name = "Nutzer -> E-Mail-Konto verbinden (WEB.DE + i-Hilfe)"; js = 'window._expectUmMailModal = true; window._expectUmMailHelpPanel = true; selectPlatform("nutzer"); showView("nutzer-email"); setTimeout(() => { document.getElementById("umMailConnectOpenBtn")?.click(); setTimeout(() => { document.querySelector("[data-um-prov-pick=\"webde\"]")?.click(); setTimeout(() => { document.querySelector("[data-um-help-field=\"password\"]")?.click(); }, 40); }, 40); }, 60);' }
    )

    $vps = @(
        @{ name = "1024x768"; w = 1024; h = 768 },
        @{ name = "1280x720"; w = 1280; h = 720 },
        @{ name = "1366x768"; w = 1366; h = 768 },
        @{ name = "1440x900"; w = 1440; h = 900 },
        @{ name = "1536x864 (24/27 Zoll 125%)"; w = 1536; h = 864 },
        @{ name = "1920x1080 (24/27 Zoll 100%)"; w = 1920; h = 1080 },
        @{ name = "2560x1440 (27/32 Zoll QHD)"; w = 2560; h = 1440 }
    )

    foreach ($v in $views) {
        $null = Send-Cdp $ws "Runtime.evaluate" @{ expression = $v.js; returnByValue = $true }
        Start-Sleep -Milliseconds 350
        $viewErrors = @()
        foreach ($vp in $vps) {
            $null = Send-Cdp $ws "Emulation.setDeviceMetricsOverride" @{ width = $vp.w; height = $vp.h; deviceScaleFactor = 1; mobile = $false }
            Start-Sleep -Milliseconds 90
            $res = Send-Cdp $ws "Runtime.evaluate" @{ expression = $checkJs; returnByValue = $true }
            $arr = $res.result.result.value | ConvertFrom-Json
            if ($arr.Count -gt 0) {
                $viewErrors += "  [$($vp.name)] $($arr -join ' | ')"
            }
        }
        if ($viewErrors.Count -gt 0) {
            $failedCount++
            Write-Host "FAIL: $($v.name)"
            foreach ($e in $viewErrors) { Write-Host $e }
        } else {
            Write-Host "OK:   $($v.name)"
        }
    }
}
finally {
    if ($ws) { try { $ws.Dispose() } catch {} }
    if ($edgeProc -and -not $edgeProc.HasExited) { try { Stop-Process -Id $edgeProc.Id -Force -ErrorAction SilentlyContinue } catch {} }
    try { $listener.Stop(); $listener.Close() } catch {}
    try { $ps.Dispose(); $rs.Close(); $rs.Dispose() } catch {}
    if (Test-Path $profileDir) { Remove-Item -Recurse -Force $profileDir -ErrorAction SilentlyContinue }
}

if ($failedCount -gt 0) {
    Write-Host "`nERGEBNIS: $failedCount Ansicht(en) mit Layout-/Überlappungsfehlern!"
    exit 1
} else {
    Write-Host "`nERGEBNIS: Alle $($views.Count) WebTool-Ansichten auf allen $($vps.Count) Desktop-Auflösungen fehlerfrei (0 Überlappungen, sauber scrollbar)!"
    exit 0
}
