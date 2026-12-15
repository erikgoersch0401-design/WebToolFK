# FitnessKind Mail-Dienst

Verbindet Gmail ueber die offizielle Google-Anmeldung und stellt Mails als Tickets bereit.

## Starten (Windows, im WebTool-Ordner)
set GOOGLE_CLIENT_ID=deine-client-id
set GOOGLE_CLIENT_SECRET=dein-clientschluessel
node mail-service/server.js

## Google-Einstellung
Autorisierte Weiterleitungs-URI: http://localhost:8765/oauth/google/callback
Testnutzer: die zu verbindende Gmail-Adresse.

## Endpunkte
- /oauth/google/start  Weiterleitung zu Google
- /api/mail/status     verbunden ja/nein
- /api/mail/tickets    letzte Mails als Tickets
