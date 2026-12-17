# FitnessKind Mail-Dienst (Lokales Backup & Zero-CMD Setup)

Verbindet Gmail ueber die offizielle Google-Anmeldung und dient dem E-Mail-Manager als lokales Backup (`http://localhost:8765`).

## Cloud-Modus vs. Lokal-Backup
- **Cloud-Modus (Standard, ohne CMD & geraeteuebergreifend):** Sobald die Verbindung unter *E-Mail-Management -> E-Mail-Konto verbinden* in der Cloud gespeichert (oder einmalig vom lokalen Dienst uebernommen) wurde, laedt und versendet das WebTool E-Mails auf jedem Computer direkt ohne CMD und ohne lokalen Server.
- **Lokal-Backup (ohne CMD-Variablen):** Starte einfach per Doppelklick **`Mail-Backup-Setup.cmd`** (im Projekt-Hauptordner oder hier in `mail-service/`). Das Setup-Programm prueft automatisch Node.js (v18+, inkl. Direkt-Link `https://nodejs.org/de/download` bzw. `winget`), legt Redirect-URI & Google-Links bereit, speichert Keys dauerhaft in `.mail-config.json` und startet `server.js` automatisch. Alternativ direkter Start ueber `start-mail-service.bat` oder `node mail-service/server.js`.

## Google-Einstellung
Autorisierte Weiterleitungs-URI: `http://localhost:8765/oauth/google/callback`
Testnutzer: die zu verbindende Gmail-Adresse.

## Endpunkte
- `/oauth/google/start`  Weiterleitung zu Google
- `/api/mail/status`       Verbindungs- und Konfigurationsstatus
- `/api/mail/config`       Client-ID / Secret / E-Mail dauerhaft lokal speichern
- `/api/mail/cloud-bundle` Lokale OAuth-Tokens einmalig in die WebTool-Cloud uebernehmen
- `/api/mail/tickets`      Letzte Mails als Tickets
- `/api/mail/reply`, `/api/mail/send` E-Mails & automatische Chat-Kopien senden
