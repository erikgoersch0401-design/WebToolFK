# Projekt-Memory & Langfristige Architektur-Vorgaben (`WebToolFK`)

Dieses Dokument hält dauerhafte Architektur-Entscheidungen und langfristige Produktziele fest, damit sie in jeder künftigen Session automatisch berücksichtigt werden.

## 1. Langfristiges Ziel: Native Windows-Desktop-App (nicht nur Browser-WebApp)
- **Entscheidung (2026-12-17):** Das `WebToolFK` (Studiomanager) soll langfristig **nicht nur als reine Browser-Webanwendung** laufen, sondern zusätzlich als **native Windows-Desktop-App** (z. B. via Electron, Tauri oder Edge WebView2) paketiert und bereitgestellt werden.
- **Konkreter Nutzen:**
  - Direkte Steuerung und automatisches Starten/Beenden lokaler Hintergrundprozesse (z. B. `mail-service/server.js`, E-Mail-Backup-Dienst oder CMD-Setup-Helfer) aus der App heraus ohne Browser-Sandbox-Einschränkungen.
  - Native Windows-Systembenachrichtigungen, direkter Zugriff auf konfigurierte lokale Ordnerpfade und kein manuelles Öffnen von CMD-Fenstern mehr nötig.
  - Bis die native Windows-App gebaut ist, bleiben die Browser-Version, `Mail-Backup-Setup.cmd` sowie das serverseitige Cloud-Functions-Backend parallel bestehen und sollten kompatibel weiterentwickelt werden.
- **Angelegte Desktop-Repos:**
  - `WebToolFKWindowsApp` (`..\WebToolFKWindowsApp`, GitHub: `https://github.com/erikgoersch0401-design/WebToolFKWindowsApp`): Offizielle native Windows-Desktop-App für WebToolFK (Studiomanager + Webseite-Editor + automatisch unsichtbar im Hintergrund gestarteter `mail-service/server.js` + native Ordner- und Setup-Steuerung via `window.FKDesktop`, Vorgänger-Entwurf unter `..\FitnessKind-WebTool-Windows`).
  - `WebAppFKWindowsApp` (`..\WebAppFKWindowsApp`, GitHub: `https://github.com/erikgoersch0401-design/WebAppFKWindowsApp`): Separate native Windows-Desktop-App für die Mitglieder-WebApp (`webapp.html`) & Webseite (`webseite.html`).
- **Offener Folgepunkt · Member-App vs. Android (`FitnessKindV6`):** Die **Member-App** (`webapp.html` / `WebAppFKWindowsApp`) muss später noch einmal komplett gegen die aktuelle Android-App (`FitnessKindV6`) gegengeprüft und genauer angeglichen werden, da einige Bereiche noch ältere Stände nutzen und neuere Android-Funktionen dort noch nicht vollständig bzw. nicht exakt umgesetzt sind.
- **Offener Folgepunkt · Einheitliche Desktop-Namen passend zu Start-Untertiteln:** In einem späteren Schritt (inkl. sauberer `%APPDATA%`-Pfad-Migration) sollen die unter Windows und auf dem Desktop angezeigten App- und Verknüpfungsnamen (`productName` / Verknüpfung) exakt an die Untertitel der Startanimation angepasst werden (**FitnessKind Studiomanagement** und **FitnessKind Member-App**).

## 2. Weitere verbindliche Konventionen
- **Update-Log pflegen:** Alle abgeschlossenen Arbeiten und offenen Langfrist-Punkte im Update-Log von `README.md` dokumentieren.
- **E-Mail-Hilfetexte neutral halten:** Alle Texte im E-Mail-Verbindungsassistenten (`app/email-providers.js` und `#umMailConnectWrap`) bleiben produkt- und portneutral.
- **Desktop Layout-Schutzregel:** Inhalte im WebTool bleiben strikt innerhalb der oberen/unteren roten Trennlinien (`102 px`) und links vom rechten Menü (`252 px`).

## 3. GitHub-First-Arbeitsweise & 10-Minuten-Monitoring-Reminder
- **GitHub-First & Synchronität:** Änderungen werden über alle 4 Repositories hinweg synchron gehalten (`FitnessKindV6`, `WebToolFK`, `WebToolFKWindowsApp`, `WebAppFKWindowsApp`), nach jeder Änderung direkt auf GitHub gepusht, verifiziert und mit Datum + Uhrzeit in allen betreffenden `README.md` vermerkt.
- **10-Minuten-WhatsApp-Reminder:** Alle 4 `README.md` werden alle 10 Minuten über GitHub ausgelesen, um den Betreiber im 10-Minuten-Takt über den aktuellen Status per WhatsApp-KI-Bot zu informieren.
