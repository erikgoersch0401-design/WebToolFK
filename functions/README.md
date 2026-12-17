# Cloud-Mail Backend (Firebase Cloud Functions · `europe-west3`)

Dieses Backend macht **alle 100 E-Mail-Anbieter** (WEB.DE, GMX, Outlook, iCloud, Yahoo, T-Online, eigene IMAP-/SMTP-Server **und** Gmail) im WebTool komplett **ohne lokales CMD-Programm** geräteübergreifend nutzbar.

## Funktionen
- **`mailGateway` (HTTPS, Region `europe-west3`):**
  - `GET /status` – Prüft Erreichbarkeit & Cloud-Mail-Status.
  - `POST /connect-imap` – Verifiziert IMAP (993/143) und SMTP (587/465) live, speichert Passwörter AES-256-GCM verschlüsselt in `webtool_secrets/mail_cloud` und legt die Strukturdaten in `webtool_config/mail_cloud` ab.
  - `GET /tickets`, `GET /ticket/:uid`, `GET /attachment/:uid/:idx`, `POST /send`, `POST /trash/:uid`, `POST /disconnect` – Alle Operationen geschützt per WebTool-Admin-Prüfung (`X-FK-Admin-Id` gegen `webtool_admins`).
- **`onEmailOutboxCreated` (Firestore-Trigger `email_outbox/{outboxId}`):**
  - Versendet automatische Chat-E-Mail-Kopien rund um die Uhr serverseitig (für IMAP/SMTP sowie Gmail), auch wenn kein Admin-Browser geöffnet ist.

## Einmalig deployen
1. Im Firebase-Projekt **`fitnessapp-c2e81`** den **Blaze-Tarif** (Pay-as-you-go mit großzügigem kostenlosem Freikontingent) aktivieren, da Google ausgehende Netzwerkverbindungen zu externen IMAP-/SMTP-Servern erst ab Blaze freischaltet.
2. Doppelklick auf **[Deploy-Cloud-Mail.cmd](Deploy-Cloud-Mail.cmd)** (oder in PowerShell/CMD im Repo-Stamm):
   ```cmd
   cd functions && npm install && cd .. && npx -y firebase-tools deploy --only functions --project fitnessapp-c2e81
   ```
3. Optionales Verschlüsselungs-Geheimnis setzen (empfohlen vor Produktivbetrieb):
   ```cmd
   npx -y firebase-tools functions:secrets:set MAIL_ENCRYPTION_KEY --project fitnessapp-c2e81
   ```
