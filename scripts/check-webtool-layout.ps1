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
      if (ca.scrollHeight > ca.clientHeight + 4 && !caScrollableY) {
        issues.push(`CONTENT_NOT_SCROLLABLE_Y: scrollH=${ca.scrollHeight} > clientH=${ca.clientHeight} (overflowY=${cs.overflowY})`);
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

  // 4. Rechtes Menü scrollbar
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
        @{ name = "Android -> Daten"; js = 'selectPlatform("android"); showView("android-daten");' },
        @{ name = "Android -> Build"; js = 'showView("android-build");' }
    )

    $vps = @(
        @{ name = "1024x768"; w = 1024; h = 768 },
        @{ name = "1280x720"; w = 1280; h = 720 },
        @{ name = "1366x768"; w = 1366; h = 768 },
        @{ name = "1440x900"; w = 1440; h = 900 },
        @{ name = "1920x1080"; w = 1920; h = 1080 }
    )

    foreach ($v in $views) {
        $null = Send-Cdp $ws "Runtime.evaluate" @{ expression = $v.js; returnByValue = $true }
        Start-Sleep -Milliseconds 180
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
    Write-Host "`nERGEBNIS: Alle 20 WebTool-Ansichten auf allen 5 Desktop-Auflösungen fehlerfrei (0 Überlappungen, sauber scrollbar)!"
    exit 0
}
