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
- **Offener Folgepunkt · Member-App vs. Android (`FitnessKindV6`):** Die **FitnessKind Member App** (`webapp.html` / `WebAppFKWindowsApp`) muss später noch einmal komplett gegen die aktuelle Android-App (`FitnessKindV6`) gegengeprüft und genauer angeglichen werden, da einige Bereiche noch ältere Stände nutzen und neuere Android-Funktionen dort noch nicht vollständig bzw. nicht exakt umgesetzt sind.
- **Umgesetzt (Desktop-Umbenennung):** Die beiden Desktop-Anwendungen und Setup-Pakete laufen jetzt direkt unter den Namen **FitnessKind Studio Manager** (`WebToolFKWindowsApp`) und **FitnessKind Member App** (`WebAppFKWindowsApp`) inklusive automatischer `%APPDATA%`-Migration von `FitnessKind WebTool` / `FitnessKind App`.

## 2. Weitere verbindliche Konventionen
- **Update-Log pflegen:** Alle abgeschlossenen Arbeiten und offenen Langfrist-Punkte im Update-Log von `README.md` dokumentieren.
- **E-Mail-Hilfetexte neutral halten:** Alle Texte im E-Mail-Verbindungsassistenten (`app/email-providers.js` und `#umMailConnectWrap`) bleiben produkt- und portneutral.
- **Desktop Layout-Schutzregel:** Inhalte im WebTool bleiben strikt innerhalb der oberen/unteren roten Trennlinien (`102 px`) und links vom rechten Menü (`252 px`).

## 3. GitHub-First-Arbeitsweise & 10-Minuten-Monitoring-Reminder (Dauerhafte Pflichtregel)
- **Grundsätzlich IMMER sofort auf GitHub hochladen:** Sobald irgendwo etwas Neues erstellt, geändert oder korrigiert wurde, wird es **grundsätzlich sofort und ohne Rückfrage** nach Branch-Prüfung (`FitnessKindV6` -> `master`, `WebToolFK` -> `master`, `WebToolFKWindowsApp` -> `main`, `WebAppFKWindowsApp` -> `main`, `FitnessKindTogetherCoding` -> `main`) auf GitHub gepusht, verifiziert und mit Datum + Uhrzeit (MEZ) in allen betroffenen `README.md` vermerkt. Bei Windows-Desktop-Änderungen werden bei Bedarf auch die Windows-Setup-Workflows (`build-windows-setup.yml`) für aktuelle GitHub-Releases angestoßen.
- **10-Minuten-WhatsApp-Reminder:** Alle 4 `README.md` werden alle 10 Minuten über GitHub ausgelesen, um den Betreiber im 10-Minuten-Takt über den aktuellen Status per WhatsApp-KI-Bot zu informieren.

## 4. Agent-Historie Backup & PDF-Zusammenfassung (Pflicht ab 18.12.2026)
- **Automatische PDF-Zusammenfassung:** Nach jeder abgeschlossenen Arbeit wird alles Getane als sauberes PDF zusammengefasst und in `FitnessKindTogetherCoding/agent-history/pdfs/` (inkl. Eintrag in `FitnessKindTogetherCoding/agent-history/index.json` für die Chat-Manager-Verlaufsansicht in Together Coding) auf GitHub (`main`) sowie in Eriks Google-Drive-Ordner (`1v0GTrlDL7IlYPs70mTGbwjk35cBqLTDz`) hochgeladen.

## 5. Trainingsplan-Backup in Memory (Rollback-Schutz ab 18.12.2026)
- **Vollständige Original-Sicherung vor der Trainingsplan-Vereinheitlichung:**
  - Android (`FitnessKindV6`): Vollkopien in `FitnessKindV6/docs/memory/trainingsplan-backup-2026-12-18/` + Rollback-Anleitung in `FitnessKindV6/docs/memory/TRAININGSPLAN_BACKUP_2026-12-18.md` (Pre-Refactor Commit `5b89c30`).
  - WebApp & Windows-Apps: Rollback-Anleitung in `WebToolFK/docs/memory/TRAININGSPLAN_BACKUP_2026-12-18.md` (Pre-Refactor Commits: `WebToolFK` `9cace31`, `WebToolFKWindowsApp` `6196ca7`, `WebAppFKWindowsApp` `34925b2`).
  - Falls Erik der vereinheitlichte Trainingsplan-Aufbau nicht gefällt, kann damit jederzeit in einem Schritt 1:1 auf den vorherigen Stand zurückgestellt werden.

