# 🏋️ FitnessKind WebTool FK – Webseite, WebApp & Studiomanager Documentation

Willkommen im Repository von **WebTool FK** (**FitnessKind Webseite, WebApp & Studiomanagement**). Dieses Dokument beschreibt die komplette Architektur, alle drei Anwendungen auf gemeinsamer Code-Basis, den Webseite-Baukasten, den zentralen Inhalt-Editor mit KI-Analyse & 1:1 System-Vorschau sowie die Firebase-Cloud-Anbindung zur Android-App **[FitnessKindV6](https://github.com/erikgoersch0401-design/FitnessKindV6)**.

> **Letzter GitHub-Upload:** Zuletzt am **19. Dezember 2026 um 13:10 Uhr (MEZ)** auf GitHub (`origin/master`) hochgeladen – **Goal erreicht: „Mein Fitnessstudio“ eigener Top-Level-Reiter direkt ÜBER „Anwendungen Übersicht“ + Idiotensicher Brand Hub v2.0 + Cloud-Rechtstexte ohne Hardcoding + C.Map Verbindung — `app/brand-hub.js`, `app/cloud-sync.js`, `app/script.js`, `app/index.html`, `app/webapp.html`, `app/webapp-studios-map.js` & gehärtete `firestore.rules` (Security-Audit-Score 4/5): `primaryMediaUrl`/`primaryMediaType` konsistent + Galerie-Button „Ersetzen“ (inkl. Storage-Bereinigung), Adresse immer getrennt (`street`, `houseNumber`, `zipCode`, `city`) mit Altdaten-Migration & Briefkopf-Sync, Webseite/Impressum-Erkennung streng als Vorschlag („Übernehmen“/„Verwerfen“, niemals Auto-Fill, CORS-sichere manuelle Text-Auswertung als Fallback), anklickbare „Fehlt noch“-Checkliste, Inline-Validierung & Verlassen-Schutz, zentrale Cloud-Rechtstexte (`admin_config/legal_texts`, 7 Dokumente, alle hart einprogrammierten „FitnessKing GmbH“-Texte aus WebApp entfernt, ehrlicher Hinweis bei fehlendem Text), Brand-Fallback auf C.Map Studio-Markern/Karten + klare deutsche Beschriftung an jedem C.Map-Button (0 UI-Emojis). Getroffene Klarstellungen: Impressum-CORS-Block liefert ehrliche deutsche Meldung + 1-Klick-Text-Einfügefeld; fehlende Rechtstexte zeigen nie Platzhalter-Texte; `firestore.rules` gehärtet im Repo (Live-Deploy erst nach FirebaseAuth-Migration).**

> **Automatisierter Monitoring- & WhatsApp-Reminder (10-Minuten-Intervall):**  
> Dieses README sowie die READMEs von [`FitnessKindV6`](https://github.com/erikgoersch0401-design/FitnessKindV6), [`WebToolFKWindowsApp`](https://github.com/erikgoersch0401-design/WebToolFKWindowsApp) und [`WebAppFKWindowsApp`](https://github.com/erikgoersch0401-design/WebAppFKWindowsApp) werden alle **10 Minuten** über GitHub ausgelesen, sodass der KI-Bot alle **10 Minuten** eine Status-Erinnerung per **WhatsApp** senden kann.  
> **GitHub-First-Workflow:** Alle künftigen Änderungen werden direkt sauber über GitHub verwaltet, gepusht, verifiziert und mit aktuellem Datum/Zeitstempel im jeweiligen README protokolliert.

> **🤖 Direkt-Auftrag für den KI-Agenten im Android-Projekt `FitnessKindV6`:**  
> Alle konkreten Anforderungen, Ist-Analyse (Stand Commit `415c4c3`), verbindlichen Firestore-Schemas (`news`, `admin_config/global_dashboard`, `courses`, `challenges`, `memberships`, `studios`, `training_plans`, `media_blobs`, `users`), Pflicht-Code für `CloudMediaLoader.kt` (animierte GIFs & `fkblob://`), Datei-Checkliste und Abnahme-Tests stehen direkt in **[Abschnitt 7: Anweisung für den KI-Agenten in `FitnessKindV6`](#-7-anweisung-für-den-ki-agenten-in-fitnesskindv6-android-cloud-anbindung)**.

> **Langfristige Architektur-Roadmap (vorgemerkt):** Das WebTool soll künftig **nicht nur als reine Browser-Webanwendung**, sondern zusätzlich als **native Windows-Desktop-App** (z. B. Electron / Tauri / WebView2, dokumentiert in [`GEMINI.md`](GEMINI.md)) umgesetzt werden – damit Hintergrunddienste (wie der E-Mail-Backup-Dienst), Ordnerstrukturen und Systembenachrichtigungen direkt ohne manuelles CMD gesteuert werden können.

---

## 🗺️ 1. Gesamtarchitektur – 3 Anwendungen auf einer Code-Basis

Das Projekt vereint drei klar voneinander getrennte Web-Anwendungen, die über Switch-Buttons und die gemeinsame Firebase-Cloud (`fitnessapp-c2e81`) miteinander verbunden sind:

| Anwendung | Einstiegsdatei | Zielgruppe | Zweck & Funktionsumfang |
| :--- | :--- | :--- | :--- |
| **1. Webseite FitnessKind** | [`app/webseite.html`](app/webseite.html) | Interessenten & Mitglieder | Erster Einstieg im Browser: Statischer GIF-Banner, 3D-Highlight-Karussell, Foto-Banner „Preise & Leistung“, Bewertungs-Karussell, dynamische Hoster-Kategorien, Switch zur WebApp. |
| **2. WebApp FitnessKind** | [`app/webapp.html`](app/webapp.html) | Mitglieder, Interessenten & Gäste | 1:1 Web-Spiegelung der Android-App `FitnessKindV6` (Home + BitMe 3D, Training/Pläne/Kurse/Wettkämpfe, Community, Crownbot, Mitglied-werden-Flow & Vertragsabschluss). |
| **3. WebTool Studiomanager** | [`app/index.html`](app/index.html) | Studiobesitzer & Admins | Zentrale Steuerzentrale für Webseite, App-Inhalte, Android App Build-Vorbereitung, Cloud-Sync, Mitglieder-, Studio- & Service-Chat-Verwaltung. |

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         FitnessKind WebTool FK                       │
├──────────────────────┬───────────────────────┬───────────────────────┤
│   🌐 Webseite        │   📱 WebApp           │   🛠️ Studiomanager    │
│   (webseite.html)    │   (webapp.html)       │   (index.html)        │
│                      │                       │                       │
│ • Statischer GIF-    │ • 4 Main-Screens 1:1  │ • Admin-Onboarding    │
│   Banner             │   zu FitnessKindV6    │ • 5-Kachel-Startscreen│
│ • 3D-Karussell       │ • BitMe 3D (M1–F5)    │ • Webseite-Editor &   │
│ • Preise & Leistung  │ • Mitglied-werden-    │   Baukasten + Planer  │
│ • Kundenbewertungen  │   Flow mit Cloud      │ • Inhalt-Editor Pro   │
│ • Hoster-Kategorien  │ • Webseite-Kugel      │   (KI, Batch, 1:1)    │
└──────────┬───────────┴───────────┬───────────┴───────────┬───────────┘
           └───────────────────────┼───────────────────────┘
                                   ▼
             ☁️ Firebase Cloud (fitnessapp-c2e81 · cloud-sync.js)
           Firestore Echtzeit-Sync + Storage / Chunk-Medienspeicher
                                   ▲
                                   │
                    🤖 Android App (FitnessKindV6)
```

---

## 🏠 2. WebTool Studiomanager – Startscreen & Navigation (`app/index.html`, `app/script.js`)

### Erst-Login & Admin-Onboarding
- Erkennt das System den **ersten Login** eines Studiobesitzers im WebTool, wird zunächst kein Dashboard angezeigt, sondern ein geführter **Onboarding-Screen zur Einrichtung eines eigenen Admin-Kontos**.
- Sobald ein Admin-Konto angelegt ist, ist der WebTool-Login ausschließlich noch mit diesem Admin-Konto möglich (betrifft nur das WebTool, nicht die Kunden-Apps).

### 5-Bereiche-Startscreen („Was möchten Sie verwalten?“)
Im Home-Startscreen bleibt die rechte Menüleiste bewusst inhaltslos. Die Verwaltung gliedert sich in **5 Kacheln**:

```text
┌──────────────────────────┬──────────────────────────┐
│        💻 Web App        │      🤖 Android App      │
├──────────────────────────┼──────────────────────────┤
│   🍎 iOS App (Bald)      │       🌐 Webseite        │
├──────────────────────────┴──────────────────────────┤
│                     🗂️ Inhalte                      │
│ Banner, News, Kurse, Wettkämpfe, Preise, Studios …  │
└─────────────────────────────────────────────────────┘
```

- **Web App:** Dashboard-Themen, Daten Zusammenfassung, Studios (Mitglieder, Check-In, Service-Chats).
- **Android App:** Bewusst getrennt vom Tagesgeschäft der Inhalte – Fokus auf **Daten Zusammenfassung (Android Übersicht)**, **App Build-Editor (Phase 2: neue Funktionen, Feature-Flags & Releases)** und **Cloud-Status**.
- **iOS App:** Strukturell vorbereitet (aktuell noch nicht entwickelt).
- **Webseite:** Daten Zusammenfassung, Inhalte bearbeiten (inkl. Baukasten), Seiten Vorschau, Änderungen übernehmen (Zeit-Planer).
- **Inhalte (eigener Bereich):** Zentrale Steuerung aller dynamischen Studio-Inhalte für **Android App**, **WebApp** und künftig **iOS** (`Daten Zusammenfassung`, `Inhalt-Editor`, `Cloud-Status`).

Weitere globale Funktionen:
- **Erscheinungsbild (Hell / Dunkel):** Einheitliches BottomSheet-/Popup-Design mit verschwommenem Hintergrund – Dark Mode ist durchgängig in Webseite, WebApp und WebTool anwendbar.
- **Quadratischer Switch-Button (Doppelpfeil-Icon):** Öffnet ein Auswahl-Popup zum direkten Wechsel zwischen **Webseite** und **WebApp**.

### Desktop Layout-Schutzregel & automatische Prüfung
Damit Inhalte im WebTool **niemals** über die obere oder untere rote Trennlinie (`100 px`), über `#studioSubNav` oder in `.right-menu` hinausragen, gelten verbindlich folgende Regeln ([`app/index.html`](app/index.html), [`app/style.css`](app/style.css)):
- `#studioSubNav` und `#contentArea` liegen gemeinsam im strikt begrenzten Flex-Container `.home-main-stage` (`top: 102px; bottom: 102px; right: 252px; overflow: hidden`).
- `#studioSubNav` fließt regulär über `#contentArea` (kein `position: absolute` + festes `top` → 0 px Überlappung garantiert).
- `#contentArea` füllt den Rest (`flex: 1 1 auto; min-height: 0;`) und scrollt vertikal (`overflow-y: auto; overflow-x: hidden;`).
- `#mainContentPlaceholder` darf für normale Ansichten **nicht** auf starres `height: 100%; align-items: center;` gesetzt werden (sonst werden höhere Inhalte nach oben über die rote Linie gedrückt); stattdessen gilt `min-height: 100%; height: auto; justify-content: flex-start;` mit `margin: auto` für zentrierte Ansichten (z. B. `.home-hub-view`).
- Vor UI-Änderungen lässt sich die Einhaltung über alle 20 Desktop-Ansichten automatisch prüfen:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\check-webtool-layout.ps1
  ```

---

## 🌐 3. Webseite, Live-Editor, Baukasten, KI-Agent & Planer

### Dateien:
- [`app/webseite.html`](app/webseite.html) – Live-Webseite für Kunden
- [`app/webseite-edit-bridge.js`](app/webseite-edit-bridge.js) – Brücke für Live-Anwendung & In-Canvas-Direktbearbeitung (`?edit=1`)
- [`app/website-builder.js`](app/website-builder.js) – Editor für **Aktuelle Webseite bearbeiten** & **Neu erstellen** (Fitnessstudio-Baukasten)
- [`app/webseite-agent.js`](app/webseite-agent.js) – KI-Agent für HTML-Analyse, Weiterleitungen & Befehle

### Kernfunktionen:
1. **Aktuelle Webseite bearbeiten & Bausteine hinzufügen:**
   - Alle bestehenden Bereiche (`GIF-Banner`, `Highlights 3D-Karussell`, `Preise und Leistung`, `Bewertungen`, `Footer & Kategorien`) sind direkt bearbeitbar und ein-/ausblendbar.
   - Über **`+ Baustein`** / **`+ Baustein hinzufügen`** lassen sich jetzt auch in der **aktuellen Webseite** jederzeit alle **9 Fitnessstudio-Bausteine** hinzufügen (`Hero / Studio-Banner`, `Trainingsbereiche`, `Mitgliedschaften & Preise`, `Kursplan`, `Öffnungszeiten & Standort`, `Kundenbewertungen`, `Probetraining-Banner`, `Eigener HTML-Bereich`, `Footer & Kategorien`), per `↑`/`↓` umsortieren und live bearbeiten.
2. **Direkte Element-Bearbeitung im Canvas:**
   - Jedes Element lässt sich anklicken, im Text ändern und größer/kleiner ziehen.
   - **Farbpalette:** Einfarbton, Farbverlauf sowie **Einzelzeichen-Färbung** für Wörter & Zahlen ab zwei Zeichen.
   - **Lesbarkeit:** Heller, dunkler, verblassen, kräftig.
   - **Animationen:** Hüpfen, Aufblasen, Platzen, um eigene Achse rotieren, spiegelverkehrt.
   - **Texteditor:** Durchgestrichen, Unterstreichen, Markieren, Einkreisen, **Übermalen** (z. B. alter Preis übermalt + neuer Preis daneben).
3. **Perfekte Foto- & GIF-Banner-Zuschneidung pro Gerät:**
   - Unabhängige Skalierung, Zoom & Positionierung getrennt für **Desktop**, **Tablet** und **Mobil** (mit 1-Klick-Kopie auf alle Geräte) – 1:1 identisch zwischen Editor-Vorschau und Live-`webseite.html`, unter vollständigem Erhalt von GIF-Animationen.
4. **HTML-Werkzeuge, Versionen & Änderungs-Planer:**
   - **HTML-einfügen** (Code-Editor), **HTML-anzeigen**, **Speichern-Popup mit Notizen**, **Versionsverlauf** und **Aktuelle Version** (identisch zu *Seiten Vorschau*).
   - **Änderungen übernehmen (Planer):** Veröffentlichungen dauerhaft oder zeitgesteuert für feste Zeiträume planen – inkl. automatischer Rückkehr zur vorherigen oder einer gewählten Version.
5. **KI-Agent (`webseite-agent.js`):**
   - Analysiert eingefügten HTML-Code auf noch nicht berücksichtigte Funktionen, schlägt Bearbeitungsfunktionen vor und speichert gelernte Funktionen dauerhaft ab.
   - Prüft **Seiten-Weiterleitungen** (intern zur Webseite gehörend vs. extern wegführend).
   - Nimmt natürliche Textanweisungen entgegen und setzt Änderungen direkt auf der Seite um.

---

## 🗂️ 4. Zentraler Inhalt-Editor Pro (`app/android-content-editor.js`, `app/content-editor-tools.js`)

Der Bereich **Inhalte** steuert alle regelmäßig aktualisierten App- & WebApp-Inhalte an einer zentralen Stelle und synchronisiert sie direkt mit Firebase Firestore:

### Alle 7 gesteuerten Inhaltsbereiche (1:1 Schema zu `FitnessKindV6`):
| Bereich | Firestore-Collection / Dokument | Inhalte |
| :--- | :--- | :--- |
| **Home-Banner & News** | `news` | Aktions-Banner, News-Texte, Design-Themen (`DashboardThemes`), GIF/Bild-Banner, Start-/Enddatum, Aktiv-Status |
| **Tipp & In-App-Banner** | `admin_config/global_dashboard` & `app_content` | Tipp des Tages, Home Hero-Banner, Training-Banner, Community-Hinweis, Gutschein-Aktion |
| **Kurse & Kurs-Banner** | `courses` | Kursname, Tag, Uhrzeit, Trainer, Studio, max. Plätze, Kurs-Banner |
| **Wettkämpfe & Challenges** | `challenges` | Titel, Schwierigkeit, Zeitraum, Belohnung, Challenge-Banner |
| **Preise & Verträge** | `memberships` | Tarifname, Aktions-Badge, Monatspreis, Startpaket, Laufzeit, Rabattmonate, Leistungen (`membershipTier`/`membershipPrice`-kompatibel) |
| **Studios & Auslastung** | `studios` | Standortname, Live-Auslastung, Adresse, Telefon, Öffnungszeiten, Maps-Link |
| **Trainingspläne** | `training_plans` | Offizielle Studio-Pläne mit Kategorie, Warmup/Cooldown, Pausenzeiten & Übungsliste |

### Pro-Werkzeuge im Inhalt-Editor:
- **🎨 Banner-Studio (Multi-Slot & Leer-Status):** Zeigt alle festen App-Banner-Plätze (`Obere Taskleiste`, `Login-Screen`, `App-Neustart`, `Home Hero`, `Home-Rotator`, `Training`) sowie Kurse & Wettkämpfe inkl. deutlicher `LEER`-Markierung. Ein neuer Banner lässt sich sowohl in der Liste als auch direkt in der 1:1 Vorschau per Mehrfach-Auswahl auf beliebige Plätze legen.
- **✂ Einzelbereich-Banner-Skalierer & App-Only-Sperre:** Jeder ausgewählte Bereich wird über eigene Bereichs-Tabs **einzeln skaliert** (`fit`, `zoom`, `posX`, `posY`, `bgColor`). Erkennt der Editor einen reinen App-Banner (`Obere Taskleiste`, `Login-Screen`, `App-Neustart`), wird eine Skalierung für **Desktop / WebApp automatisch gesperrt** (`📱 Reiner App-Banner – nur Smartphone-Größen`).
- **📱 Typische Smartphone-Zollgrößen einzeln prüfbar:** Sowohl im Skalierer als auch direkt in der 1:1 Live-Vorschau (Mini & Großansicht) lassen sich alle 5 typischen Displaygrößen einzeln durchschalten: **`5.4"` (`360×780 dp`)**, **`6.1"` (`390×844 dp`)**, **`6.4"` (`412×915 dp`)**, **`6.7"` (`430×932 dp`)** und **`6.9"` (`440×956 dp`)** – inkl. gestrichelter `5.4"`-Safe-Zone im Skalierer.
- **📚 Mehrfach-Bearbeitung (Batch-Modus):** Alle Einträge eines Bereichs gleichzeitig auf einem Bildschirm bearbeiten, neue Einträge anhängen, duplizieren und mit einem Klick (**`☁ Alle in Cloud speichern`**) gesammelt veröffentlichen.
- **✨ KI-Modus (Analyse & Auto-Ausfüllen):** Beliebigen Rohtext (Preislisten, Flyer, Kurspläne, Aktionen, Trainingspläne) oder ein Flyer-Bild analysieren – erkennt automatisch Ziel-Kategorie und sämtliche Einzelwerte (auch mehrere Einträge gleichzeitig!) und trägt sie direkt ins Einzelformular oder in den Mehrfach-Modus ein (funktioniert sofort lokal + optional erweitert über Google Gemini).
- **🎯 2-Wege-Klick-Steuerung:** Immer aktiv – ein Klick direkt in der 1:1 Vorschau springt unmittelbar in die passende Kategorie bzw. wählt im Banner-Studio den Banner-Platz an/ab (Doppelklick öffnet die Detailansicht).
- **Systemspezifische 1:1 Vorschau (keine App-Emulation!):**
  - **Android (`5.4"`–`6.9"` frei wählbar, Standard `6.1"` / `390×844 dp`):** 1:1 Abbild der nativen `FitnessKindV6`-Layouts (`activity_profile.xml`, `activity_login.xml`, `activity_main.xml` Startup-Effekt, `fragment_home.xml`, `fragment_training.xml`, `fragment_community.xml`, `fragment_ki_coach.xml`, `item_challenge_banner.xml`, `activity_voucher.xml`).
  - **WebApp (`Desktop 1280 × 800`, `Tablet 768 × 1024`, `Mobil 390 × 844`):** 1:1 echte `webapp.html` im strikten **`readonly=1`-Nur-Ansicht-Modus** (bei reinen App-Bannern automatisch gesperrt).
  - **iOS (`Bald`):** Bereits im System-Umschalter angelegt und ausgegraut.

---

## 📱 5. WebApp FitnessKind (`app/webapp.html`)

Die WebApp spiegelt die Android-App `FitnessKindV6` 1:1 im Browser wider:
- **Einheitliche Main-Screens (`Home`, `Training`, `Community`, `Webseite`-Kugel, `Crownbot`)** angepasst an das Seitenverhältnis der Anzeigefläche.
- **Home:** Vergrößertes Profilbild mit Mitteilungs-Glocke links und echtem **BitMe 3D-Avatar (`app/models/` M1–F5)** rechts, Live-Dashboard-Rotator aus der Cloud.
- **Mitglied werden:** 1:1 Ablauf aus `LoginActivity`/`JoinActivity` inkl. Live-Tarifen aus Firestore (`memberships`), Browser-Adressabfrage mit manuellem Fallback und Status-Unterscheidung (*Mitglied*, *Interessent*, *Gast*).
- **Training:** Plan-Details, Plan-Edit, Plan-Create, Kurse & Wettkämpfe 1:1 aus Android; **Vitalwerte** und **Play-Button** erhalten die klare Web-Sperre (*„In der WebApp nicht verfügbar. Wechsel in die Mobil App.“*).
- **Community:** 1:1 Übernahme aller Funktionen (Freunde, Suche, Direkt- & Gruppenchats), **Community Map** mit Web-Sperre.
- **Profil, Sicherheit & Mitgliedschaft:** Popup-Unterkategorien (ohne Biometrie & ohne „Auf Map anzeigen“), **Agilea-Verknüpfung** inkl. Icon (`app/icon_agilea.jpeg`), korrekter Vertragsanzeige unter *Meine Mitgliedschaft*.

---

## ☁️ 6. Cloud-Anbindung, Große GIFs (bis 25 MB) & Echtzeit-Sync (`app/cloud-sync.js`)

### Große animierte GIFs & HD-Banner ohne 550-KB-/1-MB-Limit
- **Stufe 1 – Firebase Storage (`banners/{ordner}/...`):** Lädt große GIFs und HD-Bilder direkt als echte Datei hoch und speichert nur die kurze HTTPS-Download-URL in Firestore (sofort kompatibel mit `Glide` in Android `FitnessKindV6`).
- **Stufe 2 – Automatischer Firestore-Chunk-Speicher (`media_blobs/{id}/chunks/{0..N}` + IndexedDB-Cache):** Falls Firebase Storage (z. B. durch Storage-Rules oder CORS) blockiert, zerlegt `cloud-sync.js` große GIFs automatisch in 420-KB-Teile, speichert im Banner-Dokument nur eine kompakte `fkblob://...`-Referenz (37 Zeichen) und setzt das animierte GIF beim Laden nahtlos und verlustfrei wieder zusammen.

### Lokale Firebase-Konfiguration (Sicherheit)
API-Keys werden **niemals** in dieses Repository eingecheckt (`*.local.js` und `app/cloud-config.local.js` stehen in `.gitignore`).
1. Vorlage [`app/cloud-config.example.js`](app/cloud-config.example.js) nach `app/cloud-config.local.js` kopieren.
2. Eigenen Firebase Web-API-Key für Projekt `fitnessapp-c2e81` eintragen.

### Verbindliche Nutzerstatus-Regel (`accountStatus`)
> Der Status eines Nutzers steht ausschließlich im Feld `accountStatus`
> seines Dokuments `users/{uid}` in Firestore. Erlaubte Werte:
> `"member"` (Mitglied), `"prospect"` (Interessent), `"guest"` (Gast).
> Jedes Programm liest nur dieses Feld. Kein Programm leitet den Status aus
> UID-Präfixen, Tier, Vertrag, Label oder alten Booleans ab. Kein Login
> schreibt einen Status. Statusänderungen passieren nur an den unten
> definierten Stellen und werden mit `accountStatusUpdatedAt` und
> `accountStatusUpdatedBy` protokolliert.

#### Schema in `users/{uid}`
- `accountStatus`: `"member"` | `"prospect"` | `"guest"`
- `accountStatusUpdatedAt`: Timestamp (ms)
- `accountStatusUpdatedBy`: `"webtool_migration"` | `"webtool_admin"` | `"app_register"` | `"app_join"` | `"webapp_register"` | `"webapp_join"` | `"import"`
- Abgeleitete Kompatibilitäts-Spiegel (werden nur geschrieben, niemals als Quelle gelesen):
  - `"member"` → `isMember = true`, `isGuest = false`, `userLabel = "First_Level User"`
  - `"prospect"` → `isMember = false`, `isGuest = false`, `userLabel = "Second_Stage User"`
  - `"guest"` → `isMember = false`, `isGuest = true`, `userLabel = "Gast"`
- Konfliktmarkierung bei Migration: `accountStatusConflict: Boolean`, `accountStatusConflictReason: String`

#### Erlaubte Stellen für Statusänderungen & Firestore Rules
- **WebTool-Migration (`webtool_migration`):** Einmalige, idempotente Batch-Migration beim Öffnen von *Nutzer verwalten → Kunden*.
- **WebTool-Admin (`webtool_admin`):** Anlegen, Bearbeiten oder Konflikt-Bestätigung in *Nutzer verwalten*.
- **Registrierung (`webapp_register` / `app_register`):** Schreibt `accountStatus = "prospect"`.
- **Vertragsabschluss / Join-Upgrade (`webapp_join` / `app_join`):** Schreibt `accountStatus = "member"` atomar mit dem Vertrag (bestehende UID bleibt erhalten).
- **Gast-Quick-Login:** Rein lokal ohne Cloud-Dokument (`accountStatus = "guest"` nur lokal).
- **Firestore Security Rules (Pflicht in `fitnessapp-c2e81`):** Nutzer dürfen ihr eigenes `accountStatus` (sowie `accountStatusUpdatedAt`/`accountStatusUpdatedBy`) **nicht** selbst ändern; nur Admin/WebTool und der Join-Vertragsabschluss dürfen es setzen.

---

## 🤖 7. Anweisung für den KI-Agenten in `FitnessKindV6` (Android Cloud-Anbindung)

> **Auftrag an den KI-Agenten im Projekt `FitnessKindV6` (`https://github.com/erikgoersch0401-design/FitnessKindV6`):**  
> Alle Inhalte, die über **WebTool FK** (`app/cloud-sync.js`) in Firebase Firestore (**Projekt `fitnessapp-c2e81`**) erstellt, bearbeitet oder gelöscht werden – insbesondere **alle Banner (inkl. animierter GIFs), News, Tagestipps, Kurse, Wettkämpfe/Challenges, Verträge/Preise, Studios, Trainingspläne und Mitgliederdaten** – müssen **live und vollständig in der Android-App `FitnessKindV6` ankommen**. Nichts mehr rein lokal/hardcoded belassen!

### 7.1 Ist-Analyse von `FitnessKindV6` (Stand Commit `415c4c3`) – Was konkret fehlt

| Bereich | Firestore-Quelle (WebTool FK) | Aktueller Stand in `FitnessKindV6` | Konkreter Handlungsbedarf |
| :--- | :--- | :--- | :--- |
| **1. Home-Banner & News** | Collection `news` | ❌ **0 Firestore-Reads.** `HomeFragment.kt` liest nur lokales `db.newsDao().getAllNewsFlow()`. `NewsEntity.kt` nutzt `Int`-PK ohne `cloudId`. | Live-Listener `addSnapshotListener` auf `news` → Upsert/Sync nach Room `NewsEntity` (mit `cloudId: String`, `bgColor`, `theme`, `bannerCrop`). |
| **2. Globale Dashboard-Config & In-App-Banner** | Doc `admin_config/global_dashboard` *(gespiegelt in `admin_config/app_content`)* | ❌ **Nur Write, kein Read.** `FirestoreSyncHelper.kt` schreibt nur in `admin_config/global_dashboard`; `HomeFragment.kt` hat `dashboardItems[0]` („Tipp des Tages“) hardcoded. `TrainingFragment.kt`, `CommunityFragment.kt` und `VoucherActivity.kt` lesen das Doc gar nicht. | Live-Listener auf `admin_config/global_dashboard`: `tipOfTheDay*` in `HomeFragment.kt` (`dashboardItems[0]`), `rotatorIntervalSec` in `restartRotator()`, `homeHeroBannerUrl`/`Active` im Home-Screen, `trainingBannerUrl`/`Text`/`Active` in `TrainingFragment.kt`, `communityNotice*` in `CommunityFragment.kt`, `voucherPromo*` in `VoucherActivity.kt`. |
| **3. Kurse (inkl. Banner!)** | Collection `courses` | ❌ **0 Firestore-Reads.** `WettkampfActivity.kt` & `WettkampfSearchActivity.kt` lesen nur lokales Room + hardcoded Seed (`Yoga Flow`, `HIIT Blast`, `Rücken-Fit`). `showCourseDetails()` lädt `course.bannerImageUrl` noch gar nicht in `ivBanner`! | Live-Listener auf `courses` (`isActive != false`) → Sync in Room `CourseEntity` (mit `cloudId: String`, `studio: String`), Hardcoded-Seed nur noch bei komplett leerer Offline-DB, **und** `bannerImageUrl` im Adapter & Detail-Sheet über `CloudMediaLoader` anzeigen! |
| **4. Wettkämpfe / Challenges (inkl. Banner!)** | Collection `challenges` | ❌ **0 Firestore-Reads.** `WettkampfActivity.kt` & `WettkampfSearchActivity.kt` nutzen nur Room + hardcoded Seed (`Bauch Beine Po`, `1000 Liegestütze`, `Marathon Hero`). `showChallengeDetails()` färbt `ivBanner` nur mit `bannerColor`, ignoriert `bannerImageUrl`! | Live-Listener auf `challenges` (`isActive != false`) → Sync in Room `ChallengeEntity` (mit `cloudId: String`, `studio: String`), und `bannerImageUrl` in Liste & Detail-Sheet anzeigen (Fallback `bannerColor`). |
| **5. Preise & Mitgliedschafts-Verträge** | Collection `memberships` | ⚠️ **Nur einmaliges `.get()`** in `JoinActivity.kt`. Kein Live-Sync in Room `MembershipEntity`. Felder `baseContractName` & `category` fehlen in `MembershipEntity.kt`. | Live-Listener auf `memberships` → Sync in Room `MembershipEntity` (`cloudId`, `baseContractName`, `category`, `isActive`, `orderIndex`). `JoinActivity.kt` filtert auf `isActive == true`, sortiert nach `orderIndex`. |
| **6. Studios & Live-Auslastung** | Collection `studios` | ⚠️ **Teilweise hardcoded.** `StudiosActivity.kt` nutzt festes `gymLocations`-Array; `HomeFragment.kt` (`updateOccupancyDashboard`) berechnet Auslastung per Zufalls-Hash statt aus Firestore! | Live-Listener auf `studios` → Sync in Room `StudioEntity` (ergänzen um `occupancy: String`, `openingHours: String`, `bannerImageUrl: String`). `HomeFragment.kt` & `StudiosActivity.kt` zeigen die echte `occupancy` aus Firestore an! |
| **7. Offizielle Trainingspläne** | Collection `training_plans` | ⚠️ **Nur Upload.** `FirestoreSyncHelper.kt` hat nur `syncTrainingPlans()` (Upload), aber keinen Download/Listener für vom WebTool veröffentlichte Studio-Pläne (`isOfficial == true`). | Live-Listener auf `training_plans` → Sync offizieller Pläne (`cloudId`, `exercisesJson`, `warmupMinutes`, `cooldownMinutes`, `restBasicSeconds`, `restIsoSeconds`, `location`) in Room `TrainingPlanEntity`, ohne lokale `isSubscribed`-Flags zu überschreiben. |
| **8. Große GIFs & HD-Banner (`fkblob://`)** | Collection `media_blobs/{blobId}/chunks/{0..N}` & Firebase Storage `banners/...` | ❌ **0 Unterstützung.** `NewsBannerManager.kt` ruft nur `Glide.with(...).load(imageUrl)` auf – `fkblob://...` und große `data:image/gif;base64,...`-Strings schlagen in Glide fehl! | Neues Modul **`CloudMediaLoader.kt`** erstellen und überall für Banner (`NewsBannerManager.kt`, `HomeFragment.kt`, `WettkampfActivity.kt`, `WettkampfSearchActivity.kt`, `TrainingFragment.kt`, `StudiosActivity.kt`) verwenden. |
| **9. Mitglieder- & Service-Daten** | `users/{uid}` & `service_requests` | ⚠️ `users` & `service_requests` existieren bereits, aber neue WebTool-Felder (`startDate`, `earliestTermination`, `termReason`, `webtoolBookings`, `webtoolPayments`) fehlen in `UserProfile.kt`. | Neue optionale Felder mit Default-Werten in `UserProfile.kt` ergänzen, damit `toObject(UserProfile::class.java)` keine Daten verliert und Änderungen aus dem WebTool in `OwnMembershipDetailsActivity.kt` live ankommen. |

---

### 7.2 Verbindliches Firestore-Schema (exakte Feldnamen aus `WebToolFK/app/cloud-sync.js`)

Der KI-Agent in `FitnessKindV6` muss exakt diese Collections und Feldnamen lesen:

1. **Collection `news` (Dokument-ID: `id`, z. B. `news_17...`)**
   - `id: String`, `title: String`, `content: String`, `imageUrl: String` (`https://...` | `data:image/...` | `fkblob://...`), `bannerCrop: Map?`, `theme: String`, `bgColor: String` (Hex, z. B. `#1A1A1A`), `startTime: Long` (ms, `0` = sofort), `endTime: Long` (ms, `0` = unbegrenzt), `isActive: Boolean`, `createdAt: Long`, `updatedAt: Long`
   - **Filter in App:** `isActive == true && (startTime == 0L || startTime <= now) && (endTime == 0L || endTime >= now)`

2. **Dokument `admin_config/global_dashboard` (identisch gespiegelt in `admin_config/app_content`)**
   - `tipOfTheDayTitle: String`, `tipOfTheDayContent: String`, `tipOfTheDayBgColor: String`, `rotatorIntervalSec: Long` (3–60 Sek.), `welcomeSubtext: String`
   - `homeHeroBannerUrl: String`, `homeHeroBannerCrop: Map?`, `homeHeroBannerActive: Boolean`
   - `trainingBannerUrl: String`, `trainingBannerText: String`, `trainingBannerActive: Boolean`
   - `topHotbarBannerUrl: String`, `topHotbarBannerActive: Boolean`, `topHotbarBannerCrop: Map<String, Any>?` *(44dp Foto/GIF statt Logo in Top Hotbar · Nur App)*
   - `loginBannerUrl: String`, `loginBannerActive: Boolean`, `loginBannerCrop: Map<String, Any>?` *(140dp Foto/GIF im Login-Screen · Nur App)*
   - `startupBannerUrl: String`, `startupBannerActive: Boolean`, `startupDurationMs: Long`, `startupBannerCrop: Map<String, Any>?` *(800–5000 ms, Standard 1500 ms · Vollbild App-Neustart · Nur App)*
   - `homeHeroBannerCrop: Map<String, Any>?`, `trainingBannerCrop: Map<String, Any>?` *(optionale Einzelbereich-Skalierung für Home Hero & Training)*
   - `communityNoticeTitle: String`, `communityNoticeText: String`, `communityNoticeActive: Boolean`
   - `voucherPromoTitle: String`, `voucherPromoCode: String`, `voucherPromoDesc: String`, `voucherPromoActive: Boolean`
   - `contentVersion: Long`, `updatedAt: Long`

3. **Collection `courses` (Dokument-ID: `id`, z. B. `co_17...`)**
   - `id: String`, `title: String`, `instructor: String` (auch `trainer: String`), `date: String`, `time: String`, `duration: String`, `description: String`, `studio: String` (z. B. `"Alle Studios"` oder `"Bergheim"`), `bannerImageUrl: String` (`https://` | `data:` | `fkblob://`), `bannerCrop: Map<String, Any>?`, `bannerColor: String` (Hex), `participants: Int`, `maxParticipants: Int`, `isActive: Boolean`, `updatedAt: Long`

4. **Collection `challenges` (Dokument-ID: `id`, z. B. `ch_17...`)**
   - `id: String`, `title: String`, `description: String` (auch `info: String`), `category: String`, `date: String`, `duration: String`, `difficulty: String`, `studio: String`, `bannerImageUrl: String` (`https://` | `data:` | `fkblob://`), `bannerCrop: Map<String, Any>?`, `bannerColor: String` (Hex), `participants: Int`, `isActive: Boolean`, `updatedAt: Long`

5. **Collection `memberships` (Dokument-ID: `docId`)**
   - `name: String` / `membershipTier: String`, `price: Double` / `membershipPrice: Double`, `starterPackagePrice: Double`, `discountedMonthsCount: Int`, `discountedPrice: Double`, `isDiscountAtStart: Boolean`, `minDuration: Int` / `contractDurationMonths: Int`, `services: String` / `Service: String`, `validFrom: String`, `validUntil: String?`, `promotionName: String?`, `baseContractName: String?`, `category: String`, `orderIndex: Int`, `isActive: Boolean`, `updatedAt: Long`

6. **Collection `studios` (Dokument-ID: Studio-Name)**
   - `name: String`, `address: String`, `phone: String`, `occupancy: String` (auch `status: String`, z. B. `"wenig besucht"`, `"gut besucht"`, `"stark besucht"`, `"voll"`), `openingHours: String`, `latitude: Double`, `longitude: Double`, `reviewUrl: String`, `googleMapsUrl: String`, `bannerImageUrl: String`, `lastUpdate: Long`

7. **Collection `training_plans` (Dokument-ID: `docId`)**
   - `id: Any` (String oder Long), `name: String`, `category: String`, `description: String`, `creatorName: String`, `location: String`, `warmupMinutes: Int`, `cooldownMinutes: Int`, `restBasicSeconds: Int`, `restIsoSeconds: Int`, `exercisesJson: String`, `isOfficial: Boolean`, `lastUpdated: Long`

8. **Collection `media_blobs/{blobId}/chunks/{0..N}` (für `fkblob://{blobId}`)**
   - Dokument `media_blobs/{blobId}`: `mime: String` (z. B. `image/gif`, `image/png`, `image/jpeg`), `chunkCount: Int`, `totalLength: Int`
   - Subcollection `chunks`: Dokumente mit `index: Int` (`0..N-1`) und `data: String` (Teil-String der gesamten Base64-Data-URL `data:image/gif;base64,...`)

---

### 7.3 Pflicht-Anforderung: `CloudMediaLoader.kt` (damit animierte GIFs & `fkblob://`-Banner in Android laufen)

Der KI-Agent in `FitnessKindV6` muss ein zentrales Objekt **`CloudMediaLoader.kt`** anlegen und in `NewsBannerManager.kt` sowie allen Kurs-/Wettkampf-/Home-/Training-Bannern nutzen:
1. **`https://...` / `http://...`:** Direkt über `Glide.with(imageView).load(url).centerCrop().into(imageView)` laden (Glide spielt animierte GIFs automatisch ab).
2. **`data:image/...;base64,...`:** Präfix bis `,` abschneiden → `android.util.Base64.decode(b64, Base64.DEFAULT)` → `ByteArray` direkt an `Glide.with(imageView).load(bytes).centerCrop().into(imageView)` übergeben (animierte GIFs funktionieren aus `ByteArray` verlustfrei!).
3. **`fkblob://<blobId>`:**
   - Zuerst lokalen Disk-Cache prüfen: `File(context.cacheDir, "fkblobs/$blobId.bin")` – falls vorhanden, sofort per `Glide.with(imageView).load(cacheFile)` anzeigen.
   - Sonst asynchron über Coroutines (`Dispatchers.IO`): `Firebase.firestore.collection("media_blobs").document(blobId).collection("chunks").get().await()`, nach Feld `index` aufsteigend sortieren, alle `data`-Strings zusammenfügen, Base64-Teil (nach `,`) in `ByteArray` dekodieren, in `cacheFile` speichern und auf `Dispatchers.Main` via `Glide.with(imageView).load(cacheFile).centerCrop().into(imageView)` anzeigen.
   - Wichtig: Vor dem Setzen prüfen, ob `imageView.tag == url` noch aktuell ist (damit RecyclerView-Recycling keine falschen Banner anzeigt!).

---

### 7.4 Konkrete Datei-Checkliste für den KI-Agenten in `FitnessKindV6`

1. **Neu anlegen: `CloudMediaLoader.kt`** – universeller Banner-/GIF-Loader für `https://`, `data:`, `fkblob://` mit Disk-Cache in `cacheDir/fkblobs`.
2. **Neu anlegen: `CloudContentSyncManager.kt`** – zentraler Singleton mit `startRealtimeSync(context: Context)` (gestartet in `FitnessKindApp.onCreate()` bzw. `ProfileActivity.onCreate()`):
   - Hält aktive Firestore-`ListenerRegistration`s für `news`, `admin_config/global_dashboard`, `courses`, `challenges`, `memberships`, `studios`, `training_plans`.
   - Synchronisiert jede Änderung automatisch in `AppDatabase` (Room), **behält aber lokale Nutzer-Flags** wie `CourseEntity.isSubscribed`, `ChallengeEntity.isSubscribed`, `StudioEntity.isFavorite`, `TrainingPlanEntity.isSubscribed` über Matching per `cloudId`!
   - Löscht Einträge aus Room, die in Firestore gelöscht oder auf `isActive == false` gesetzt wurden.
3. **`AppDatabase.kt` & Entities aktualisieren** (DB-Version von `71` auf `72` erhöhen):
   - `NewsEntity.kt`: `cloudId: String = ""`, `bgColor: String = "#1A1A1A"`, `theme: String = "Gym"` ergänzen.
   - `CourseEntity.kt`: `cloudId: String = ""`, `studio: String = "Alle Studios"` ergänzen.
   - `ChallengeEntity.kt`: `cloudId: String = ""`, `studio: String = "Alle Studios"` ergänzen.
   - `StudioEntity.kt`: `occupancy: String = "gut besucht"`, `openingHours: String = ""`, `bannerImageUrl: String = ""` ergänzen.
   - `MembershipEntity.kt`: `cloudId: String = ""`, `baseContractName: String? = null`, `category: String = "Mitglieder"` ergänzen.
   - `TrainingPlanEntity.kt`: `cloudId: String = ""`, `isOfficial: Boolean = false` ergänzen.
   - `UserProfile.kt`: `startDate: String = ""`, `earliestTermination: String = ""`, `termReason: String = ""` ergänzen.
4. **UI-Screens an die Live-Cloud-Daten & `CloudMediaLoader` koppeln:**
   - `NewsBannerManager.kt` → `CloudMediaLoader.loadBanner(...)` verwenden.
   - `HomeFragment.kt` → `admin_config/global_dashboard` live beobachten (`dashboardItems[0]` Tipp des Tages, `rotatorIntervalSec`, optionales `homeHeroBannerUrl`), `updateOccupancyDashboard()` auf echte `studio.occupancy` aus Room/Firestore umstellen, `news`-Banner über `CloudMediaLoader` laden.
   - `WettkampfActivity.kt` & `WettkampfSearchActivity.kt` → Room-`Flow` (`collectLatest`) statt einmaligem `loadData()` nutzen, Hardcoded-Seeds nur noch als Offline-Fallback wenn Cloud leer ist, und `bannerImageUrl` in Listen-Karten + Detail-BottomSheet (`ivDetailBanner`) via `CloudMediaLoader` rendern (Fallback `bannerColor`).
   - `TrainingFragment.kt` → `trainingBannerUrl`/`Text`/`Active` aus `admin_config/global_dashboard` anzeigen.
   - `CommunityFragment.kt` → `communityNoticeTitle`/`Text`/`Active` anzeigen.
   - `StudiosActivity.kt` → Studio-Liste & Auslastung aus Room/Firestore statt nur aus dem statischen `gymLocations`-Array beziehen.
   - `TrainingsplaeneActivity.kt` → Offizielle Cloud-Pläne (`isOfficial == true`) in der Plan-Auswahl anzeigen.

### 7.5 Abnahme-Test (nach Umsetzung in `FitnessKindV6`)
1. Im **WebTool FK** unter **Inhalte → Inhalt-Editor** einen neuen **Kurs mit animiertem GIF-Banner** anlegen und speichern → muss sofort in **WebApp** (`Training → Kurse`) **und** in **Android `FitnessKindV6`** (`Training → Wettkämpfe & Kurse → Suche`) inkl. laufendem GIF erscheinen.
2. Im **WebTool FK** einen **Home-Banner / News** sowie den **Tipp des Tages** ändern → muss ohne App-Neustart in **WebApp Home** und **Android `HomeFragment`** live umspringen.
3. Im **WebTool FK** unter **Verträge verwalten** oder **Inhalte → Preise/Verträge** einen Tarif ändern/deaktivieren → muss sofort im **Mitglied-werden-Flow** in WebApp **und** Android `JoinActivity` aktuell sein.
4. Im **WebTool FK** die **Studio-Auslastung** ändern → muss in WebApp **und** Android `HomeFragment` / `StudiosActivity` live aktualisiert werden.
5. **Skalierungs-Abnahme auf `5.4"` (`360dp`) und `6.9"` (`440dp`):** Jeden Banner-Slot (Top Hotbar, Login, App-Neustart, Home Hero, Home-Rotator, Training, Kurse, Wettkämpfe) mit individuellem Zoom/Fokuspunkt speichern → muss auf kleinen und großen Smartphones unverzerrt, ohne abgeschnittene Ränder und exakt am gewählten Ausschnitt sitzen.

---

### 7.6 ⚠️ PFLICHT-REGEL für den KI-Agenten in `FitnessKindV6`: Bildschirmgrößen- & Banner-Skalierung (`5.4"`–`6.9"` – immer passend!)

> **VERBINDLICHE ANWEISUNG AN DEN APP-KI-AGENTEN (`FitnessKindV6`):**
> Jeder Banner-Bereich wird im WebTool FK **einzeln** für seinen exakten App-Container skaliert. Die Android-App **MUSS** beim Rendern aller Cloud-Banner die Bildschirmbreite/Displaygröße (`5.4"` bis `6.9"`) sowie die gespeicherten `*BannerCrop` / `bannerCrop`-Metadaten berücksichtigen, sodass **kein Banner jemals verzerrt, gestaucht, zu klein oder ungünstig abgeschnitten** erscheint!

#### 1. Verbindliche Referenz-Displaygrößen (Zoll → Android `dp`)
| Kategorie | Displaygröße | Breite × Höhe (`dp`) | Typische Geräte | Verhalten der App |
| :--- | :--- | :--- | :--- | :--- |
| **Kompakt** | **`5.4"`** | **`360 × 780 dp`** | Kleine Android-Geräte / iPhone mini | **Safe-Zone-Referenz!** Keine Ränder/Overlays dürfen wichtige Motivteile abschneiden; feste Höhen dürfen nicht überlaufen. |
| **Standard** | **`6.1"`** | **`390 × 844 dp`** | Galaxy S24 / Pixel 8a | Haupt-Referenzgröße im WebTool FK. |
| **Mittel** | **`6.4"`** | **`412 × 915 dp`** | Pixel 8 / Galaxy A55 | Banner füllen `match_parent` (abzgl. Container-Margins) proportional ohne Verzerrung. |
| **Groß** | **`6.7"`** | **`430 × 932 dp`** | Galaxy S24+ / Pixel 8 Pro | Gleiche Banner-Höhe in `dp`, breitere Fläche sauber über Fokuspunkt (`posX`/`posY`) gefüllt. |
| **Ultra** | **`6.9"`** | **`440 × 956 dp`** | Galaxy S24/S25 Ultra | Keine Pixel-Streckung, kein Leerraum innerhalb des Cards-Rands. |

#### 2. Exakte Container-Regeln pro Banner-Slot
| Banner-Slot | Ziel-System | Container-Breite | Container-Höhe | Radius / Rahmen | Pflicht-Skalierung |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `top_hotbar` (`#cardTopHotbarBanner`) | **Nur App** *(kein Desktop)* | `screenWidthDp - 132dp` (`0dp` weight `1`) | `44dp` | `10dp` / `1dp #FF0000` | Niemals `fitXY`! Seitenverhältnis strikt wahren (`centerCrop` oder `fitCenter` je `crop.fit`). |
| `login` (`#cardLoginBanner`) | **Nur App** *(kein Desktop)* | `match_parent` (`screenWidthDp - 32dp`) | `140dp` | `16dp` / `2dp #FF0000` | Responsive Breite `match_parent`, Höhe `140dp`, Fokuspunkt aus `loginBannerCrop`. |
| `startup` (`#startupRoot`) | **Nur App** *(kein Desktop)* | `100%` Vollbild (`match_parent`) | `100%` Vollbild (`match_parent`) | `0dp` auf `#000000` | Immer bildschirmfüllend auf `#000000` (`300ms` Fade-In), respektiert `startupBannerCrop.fit` (`cover` vs. `contain`), **Edge-to-Edge sicher** (keine Verzerrung bei 19.5:9 vs. 20:9). |
| `home_hero` (`#cardHomeHeroBanner`) | App + WebApp | `match_parent` (`screenWidthDp - 32dp`) | `150dp` | `16dp` / `2dp #FF0000` | Responsive Breite, Fokuspunkt aus `homeHeroBannerCrop`. |
| `home_rotator` (`#cardTip` / `news`) | App + WebApp | `match_parent` (`screenWidthDp - 32dp`) | `160dp` | `16dp` / `3dp #FF0000` | Hintergrundbild mit Scrim; `bannerCrop` aus `news`-Dokument anwenden. |
| `training` (`#cardTrainingBanner`) | App + WebApp | `match_parent` (`screenWidthDp - 32dp`) | `140dp` | `16dp` / `2dp #FF0000` | Unterzeile (`#tvTrainingBannerText`) darf das Hauptmotiv nicht verdecken (`posY` respektieren). |
| `courses` & `challenges` (`item_challenge_banner.xml`) | App + WebApp | `match_parent` (`screenWidthDp - 32dp`) | `160dp` (davon `40dp` Footer-Bar) | `16dp` / `3dp #FF0000` | `bannerCrop` aus `courses`/`challenges`-Dokument anwenden. |

#### 3. Pflicht-Format der `bannerCrop` / `<slot>BannerCrop`-Metadaten aus Firestore
Jeder Banner-Slot kann ein optionales Objekt speichern:
```json
{
  "fit": "cover",
  "zoom": 1.25,
  "posX": 50,
  "posY": 35,
  "bgColor": "#000000",
  "phoneKey": "6_1",
  "dpW": 358,
  "dpH": 150
}
```
**Umsetzungs-Pflicht in `CloudMediaLoader.kt` (Android `FitnessKindV6`):**
1. **`fitXY` ist streng verboten!** Kein Banner-`ImageView` darf `scaleType="fitXY"` verwenden (führt bei `5.4"`–`6.9"` sofort zu gestauchten/gestreckten Logos & Fotos).
2. **`fit == "contain"` (Einpassen):** `imageView.scaleType = ImageView.ScaleType.FIT_CENTER` + Container-Hintergrundfarbe auf `crop.bgColor` (z. B. `#000000`) setzen – perfekt für Logos oder Startup-Vollbild-Banner, die niemals beschnitten werden dürfen.
3. **`fit == "cover"` (Füllen, Standard):** Custom Focal-Point-Transformation (oder `ImageView.ScaleType.MATRIX` + `Matrix`-Berechnung nach `onLayout`/`onResourceReady`) nutzen:
   - Basis-Skalierung `baseScale = max(viewW / imgW, viewH / imgH)` so dass der Container auf jeder Breite (`360dp` bis `440dp`) komplett ohne Lücken gefüllt ist.
   - Zusätzlicher Zoom `effectiveScale = baseScale * crop.zoom.coerceIn(1f, 3f)`.
   - Verschiebung über Fokuspunkt `posX` (`0..100` %) und `posY` (`0..100` %):
     ```kotlin
     val dx = (viewW - imgW * effectiveScale) * (crop.posX / 100f)
     val dy = (viewH - imgH * effectiveScale) * (crop.posY / 100f)
     ```
   - Bei animierten GIFs (`GifDrawable`) die Matrix über `imageView.scaleType = ImageView.ScaleType.MATRIX` + `imageView.imageMatrix = matrix` anwenden (oder `Glide`-`BitmapTransformation` für statische Bilder und `MATRIX` für `GifDrawable`), damit die GIF-Animation flüssig weiterläuft UND die Skalierung exakt stimmt!
4. **Orientierungs- & Größenwechsel:** Bei `onSizeChanged` / Layout-Änderung (z. B. Split-Screen, Foldables, unterschiedliche Displaybreiten `360dp`–`440dp`) die Matrix automatisch neu berechnen, damit das Bild **immer passend** im Rahmen sitzt.
5. **Reine App-Banner nicht für Desktop erzwingen:** `topHotbarBannerUrl`, `loginBannerUrl` und `startupBannerUrl` sind ausschließlich Smartphone-Banner (Android-App) – deren Layouts bleiben strikt auf mobile Smartphone-Proportionen (`5.4"`–`6.9"`) ausgelegt.

---

## 📋 GitHub Release Notes Summary

```markdown
## WebTool FK – Major Release: Webseite-Baukasten, Inhalt-Editor Pro & Cloud-GIF-Engine

- **3-in-1 Architektur:** Webseite (`webseite.html`), WebApp (`webapp.html`) und Studiomanager (`index.html`) auf gemeinsamer Code-Basis mit durchgängigem Dark/Light Mode und Switch-Popup.
- **Admin-Onboarding & 5-Kachel-Startscreen:** Erst-Login-Erkennung mit verpflichtender Admin-Einrichtung sowie eigener Bereich **Inhalte** getrennt von **Android App (Build-Editor)**.
- **Webseite-Editor & Baukasten:** Alle 9 Fitnessstudio-Bausteine jetzt auch in der *aktuellen Webseite* hinzufügbar, gerätespezifischer Foto-/GIF-Banner-Zuschnitt (Desktop/Tablet/Mobil), Element-Editor (Farben, Verläufe, Einzelzeichen, Animationen, Übermalen), KI-Agent, Versionsverlauf & Zeit-Planer.
- **Inhalt-Editor Pro:** Quick-Action-Bar, Banner-Skalierer, Mehrfach-Bearbeitung (Batch-Save), KI-Modus mit automatischer Werterkennung, Vorschau-Klick-Tool und **echte 1:1 System-Vorschau ohne App-Emulation** (`Android FitnessKindV6` | `WebApp Desktop/Tablet/Mobil` | `iOS` ausgegraut).
- **Cloud-Medien-Speicher:** Animierte GIFs bis 25 MB über Firebase Storage + automatischen Firestore-Chunk-Fallback ohne Größenfehler.
```


---

## Update-Log (immer pflegen)

- [x] **19.12.2026, 12:44 Uhr (MEZ) · Goal erreicht (Community Map v4.0 mit BitMes & Studio Manager Heatmap-Karte — Referenzvideo `1_bYHnwt58Et0oMCiRTH_ik9bGF5GC9-V`):**
  - **Einheitlicher Map-Kern (`app/webapp-studios-map.js` v4.0, `app/cloud-sync.js`, `app/webapp.html`, `app/index.html`, `app/script.js`):** CartoDB-Dark + OpenStreetMap-Fallback (nie leer/beige, 0 UI-Emojis), nicht-blockierender Studio-Filter oben, sichtbare deutsche Berechtigungs- & Fehler-Meldungen mit „Wiederholen“ / „Einstellungen öffnen“, Vollkörper-BitMes live (inkl. Sofort-Refresh nach BitMe-Speichern), Freunde-Cluster, echtes Open-Meteo Live-Wetter mit Animation (abschaltbar), anonymisierte Heatmap (`>= 3` Personen, Studios klickbar darüber), drehbarer 3D-Globus mit Tag/Nacht-Seite, ehrliches Opt-in „Entdeckt Prozent“ & eigenes **C.Map-Einstellungen**-Menü statt allgemeinem App-Menü.
  - **Studio Manager & Datenschutz (`firestore.rules` Audit-Score 4/5):** Neue **Studios- & Heatmap-Karte** im Studio Manager (`index.html`/`script.js`) nutzt exakt dieselbe Map-Logik (Studios, Live-Wetter, 3D-Globus, anonymisierte Heatmap `>= 3`, strikt ohne private Kundenstandorte). Gehärtete `firestore.rules` mit owner-only `users/{uid}/private_map/settings`, k-Anonymität (`>= 3`) auf `community_map_heatmap`, serverseitiger `expiresAt`-Grenze (5-Min.-Toleranz) & Null-Staff-Zugriff auf `community_map_presence` sowie gegen Consent-Spoofing gehärteten `friendships`. 1:1 synchronisiert nach `WebToolFKWindowsApp` & `WebAppFKWindowsApp`.
- [x] **19.12.2026, 12:07 Uhr (MEZ) · Goal erreicht (BitMe Avatar Manager v3.1.0 — Aufgabe 5b Detail-Referenzvideo `1WMGgy875V0YY8VoX4EgKJFU0atwK4n9s` & Meshy-Konto `fk.erik23@gmail.com`):**
  - **Bühne, Navigation & alle Detail-Kategorien (`app/bitme-engine.js` v3.1.0, `app/index.html`, `app/webapp.html`):** Obere Bühnenleiste ohne Kopf-Überlappung (Zoom-Leiste sauber unten), 6 Haupt-Reiter (**Fashion**, **Kleiderschrank**, **Avatar**, **Selfie**, **Haustier**, **Szenerie** + Studio **Rendersystem**); **Selfie** (8 Selfie-Posen, Kamera-Ausschnitt Gesicht/Oberkörper, getrennte Selfie-Hintergründe), **Haustier** (5 eigene 3D-Look-Haustiere × 6 Farben neben der Figur bei einheitlicher Community-Karten-Größe), **Szenerie & Posen getrennt** (inkl. Lounge `cozy_room`, `gradient_sky`, `gradient_sunset` & **Sitz-Pose** `sit`), **Kamera / Gesicht** (5 Gesichtsformen + `m1–f6`), **Bart & Piercings** (Ohr-/Nasen-/Brauen-Piercings × 5 Farben + Brille/Tönung), **Haut & Ohren** (4 Ohrenformen + Hörgerät L/R/L+R + Sommersprossen/Falten), **Augen & Brauen**, **Nase & Mund**, **Körperbau** (5 Körperform-Kacheln + Größenregler).
  - **27-Key-Cloud-Schema & Meshy-Doku:** `toCloudProfile()` schreibt exakt 27 Top-Level-Keys (`face`/`layer`/`acc`/`selfie`, `<= 35` Keys Firestore Rules, 100 % Roundtrip verifiziert); bestätigtes Meshy-Konto **`fk.erik23@gmail.com`** & alle `m1–m5`/`f1–f5` Fundorte (`b11d342`/`9aebd03`/Drive-ZIPs 17.12., 0 Alt-GLBs in Apps) in `docs/memory/BITME_ASSETS_LICENSE_2026-12-19.md` dokumentiert. 1:1 synchronisiert nach `WebToolFKWindowsApp` & `WebAppFKWindowsApp` (`0` UI-Emojis).
- [x] **19.12.2026, 11:03 Uhr (MEZ) · Goal erreicht (BitMe Upgrade auf hochwertiges 3D-Niveau v3.0.0 + `m1–m6`/`f1–f6`- & Meshy.ai-Audit):**
  - **Hochwertige 3D-Look-Engine (`app/bitme-engine.js` v3.0.0, `app/cloud-sync.js`, `app/webapp.html`, `app/index.html`):** 100 % eigenständige, lizenzfreie prozedurale 3-Punkt-Licht-Canvas-Engine (Key-/Rim-Light, zylindrische Volumenschattierung, weiche Schatten, Subsurface-Glow, 0 UI-Emojis, kein Bitmoji-/Snapchat-Nachbau, keine Alt-GLBs) mit moderner Standard-Garderobe (Sand-Zip-Jacke, weißes Shirt, Indigo-Jeans, Sneaker; FitnessKind-Rot nur noch als dezenter Akzent).
  - **Avatar-Manager-Aufbau:** Große zentrale Vorschau, 4 Zoom-Stufen (**Ganzkörper**, **Oberkörper**, **Gesicht**, **Selfie**), 3 Haupt-Tabs (**Fashion**, **Kleiderschrank**, **Avatar** + Studio-Manager-Tab **Rendersystem**), visuell gerenderte Kachel-Vorschauen, 12 `m1–m6`/`f1–f6`-Archetypen, 12 Frisuren + 14 Haarfarben + Strähnen, 8 Hauttöne, Gesichts-/Körperoptionen, Jacken/Oberteile/Hosen/Rock/Kleid/Schuhe/Brillen (Gelb/Schwarz + Tönung)/Hut/Uhr (links/rechts/beide)/Rucksack/Schmuck, 8 Posen, 8 Szenerien, 10 kuratierte Outfits + eigene gespeicherte Outfits, **Rückgängig & Wiederholen**, **Zufall**, **Standard**, **Abbrechen-Warnung**, automatisches Cloud-Nachladen beim Öffnen (`openBitMe`), einheitlicher 512×512 PNG-/GIF89a-Export & kompaktes 26-Key-Cloud-Schema (`toCloudProfile`, `<= 35` Keys für `firestore.rules`, `profilePicUrl` unberührt). 1:1 synchronisiert nach `WebToolFKWindowsApp` & `WebAppFKWindowsApp`.
  - **Aufgaben 7 & 8 (`m1–m6`/`f1–f6`-Audit & Meshy.ai-Lizenz, Stand 19.12.2026, 10:35 Uhr MEZ):** Dokumentiert in `docs/memory/BITME_ASSETS_LICENSE_2026-12-19.md`. 10 historische Meshy.ai-GLBs (`BitME_Standard_F1..F5.glb`, `BitME_Standard_M1..M5.glb` = 400,30 MB + `Anatomic_3D_Modell_for_TP.glb` = 45,75 MB) in Git-Historie (`FitnessKindV6 @ b11d342`, `WebToolFK @ 9aebd03`, `WebToolFKWindowsApp @ cda73b1`, `WebAppFKWindowsApp @ f37b0b9`) & Google-Drive-ZIPs (`1w7fxRwu9QpV6PWryDUWC3V0AccFghhsu`, `1LnETdWqlksrZpU_ygDgO_uRSyUYyL-Zw`, `1mLecCoYZv655evpXTRwyJ_9Ud45FPiaz`, `1GfLtHN1AcucgufACe0hcGF7e2vHX_oAy`, `1vm7Yv6gDTqJIpQwC8nEiDo0J9N0Ht-qW`) nachgewiesen; **`m6` & `f6` existierten nie** (jetzt neu als eigene v3.0.0-Archetypen enthalten). Alt-GLBs bleiben aus Lizenz- und 16-KB-Gründen strikt im Archiv.
- [x] **19.12.2026, 08:15 Uhr (MEZ) · Goal erreicht (App-Updater Restpunkte: Release-Metadaten im Studio-Manager Inhalt-Editor):**
  - Neuer Bereich **„App-Update / Release-Metadaten“** (`cat === "app_release"`) in `app/android-content-editor.js` + `getAppReleaseMetadata()` / `saveAppReleaseMetadata()` in `app/cloud-sync.js` (nur Studio Manager/Admin; Member `webapp.html` bleibt streng Anzeige ohne Verwaltung).
  - Alle 8 Felder (`versionCode`, `versionName`, `Tag`, `Commit-Zahl`, `Download-Link`, `Dateigröße Bytes`, `SHA-256`, `Release-Notizen`) inkl. `updatedAt` per `{ merge: true }` in `admin_config/global_dashboard` speichern & zurückladen (Community/Banner bleiben unberührt); sichtbare Quelle & `Europe/Berlin`-Zeitstempel; Validierung (`versionCode >= 1`, `https://`, 64-Hex SHA-256 oder leer mit klarer Sicherheitswarnung) + 1-Klick-Vorbefüllung aus GitHub Latest Release. 1:1 synchronisiert nach `WebToolFKWindowsApp` & `WebAppFKWindowsApp`.
- [x] **19.12.2026, 07:56 Uhr (MEZ) · Goal erreicht (App-Updater 1:1 mit Windows & Android vereinheitlicht):**
  - Studio Manager (`app/index.html`, `app/script.js`) und Member WebApp (`app/webapp.html`) zeigen jetzt direkt über dem `EnergyWave`-Balken die echte Prozentzahl (`0 %–100 %`) + aktuelle Phase sowie beim Commit-Zähler stets Quelle (`GitHub Releases & Compare API`) und exakten `Europe/Berlin`-Zeitstempel (0 UI-Emojis). 1:1 synchronisiert nach `WebToolFKWindowsApp` und `WebAppFKWindowsApp`.
- [x] **19.12.2026, 03:42 Uhr (MEZ) · Goal erreicht (BitMe neu: manueller Editor, Prompt-Rendersystem, Alt-GLBs raus):**
  - **Bestand gesichert (Aufgabe 1):** Alle 10 alten BitMe-GLBs (`app/models/BitME_Standard_F1..F5.glb`, `M1..M5.glb` = ~397 MB; gesamt inkl. Android `Anatomic_3D_Modell_for_TP.glb` = 11 GLBs / 446,05 MB) sowie 5 Legacy-Kotlin-Dateien, 5 Layouts und 64 Drawables wurden vollständig inventarisiert (`docs/memory/BITME_LEGACY_BACKUP_2026-12-19.md`), als Quellcode-Archiv + Anleitung in Google Drive gesichert (IDs `1vm7Yv6gDTqJIpQwC8nEiDo0J9N0Ht-qW` & `1luGtSLNYtiz3pl181Y3zlNCX198wse9G`, Git-Wiederherstellung via `git checkout 9aebd03 -- app/models/`) und erst danach entfernt.
  - **Neues BitMe-System & Prompt-Rendersystem (Aufgaben 2–4):** Neue, 100 % eigene & lizenzfreie Vektor-/Canvas-Engine `app/bitme-engine.js` (kein Bitmoji/Snapchat-Nachbau, keine fremden Assets, 0 UI-Emojis) mit echtem 512×512 PNG- und animiertem **GIF89a**-Renderer, Prompt-zu-Parameter-Parser, 3 Vorschau-Größen (1:1 Standard, Handy 9:16, Community-Karte & Chat), Rückgängig, Zufall, Zurücksetzen, Speichern, Abbrechen-Warnung bei ungespeicherten Änderungen sowie allen Optionen (Haare Form/Farbe, Hautfarbe, Augen, Mund, Bart, Brille Gelb/Schwarz/weitere mit & ohne Tönung, Uhr links/rechts/beide, Rucksack mit/ohne, Oberteil/Hose/Schuhe, 5 Studio-Outfits, transparenter/wählbarer Hintergrund). Integriert im **Studio Manager Inhalt-Editor** (`bitme_templates` + optionales KI-Anbieter-Setup *„Bereit, Live-Verbindung braucht Einrichtung“*) und in der **Member WebApp** (`app/webapp.html`, `<model-viewer>` entfernt).
  - **Cloud, Foto-Schutz & Regeln (Aufgabe 5):** Strukturierte Speicherung in Firestore (`users/{uid}` `bitMeProfile`/`bitMeImageUrl`/`useBitMeAvatar`) + Firebase Storage (`bitme_renders/{uid}/...` & `bitme_templates/...`). Normales Community-Foto (`profilePicUrl`) wird niemals überschrieben; Nutzer kann BitMe jederzeit löschen und wieder das Foto nutzen. `firestore.rules` über `firestore-rules-author` erweitert & durch `firebase-rules-auditor` mit **Score 4/5** abgenommen; `storage.rules` erweitert (**wichtig: `storage.rules` unter Firebase Console → Storage → Regeln veröffentlichen, NICHT unter Firestore!**).
- [x] **19.12.2026, 03:15 Uhr (MEZ) · Goal erreicht (Aufgaben 1–8 Komplettpaket):**
  - **Aufgaben 1 & 2 (Moderner Cloud-Anrufbeantworter + Tickets/Transkription/Rückrufe):** Neues Modul `app/voicemail-module.js` (6 Cloud-Telefonie-Anbieter inkl. Twilio empfohlen, sipgate, Placetel, easybell, 3CX/SIP-Trunk, Manuelle Weiterleitung; Einrichtungs-Assistent, geschützter Webhook-URL-Generator, Testanruf-Simulation mit abspielbarem Audio, Datenschutz-/Einwilligungspflicht vor Transkription, konfigurierbare Aufbewahrungsfrist & echtes Löschen in Firestore+Storage, Bot-Anbindung ohne Mensch-Täuschung, Audio-Player `0.75x–2x`, deutsches Transkript, Kundenkarte mit Dubletten-Warnung & Finanzen-Recht-Schutz, Click-to-Call/Rückruf-Protokoll + automatische Wiedervorlage in `webtool_followups`, Blocklist & Audit-Log). Direkt im **Ticket Management** unter **Anrufbeantworter** & **Rückrufe** (Platzhalter „Noch in Entwicklung“ entfernt). Serverseitiger signaturgeprüfter Webhook `voicemailWebhook` in `functions/index.js` *(Status: bereit, Live-Verbindung braucht Einrichtung + `firebase deploy --only functions` + Webhook-Secret in Env/`webtool_secrets`)*.
  - **Aufgabe 3 (Bezahlung & Finanzen – 9 Unterkategorien):** `app/payments-module.js` ausgebaut mit allen 9 Unterkategorien in exakter Reihenfolge (`Übersicht` inkl. großem Button **„Bezahlungstool einrichten“**, `Zahlungsanbieter einrichten` inkl. Stripe/PayPal/Mollie/Klarna/SumUp/Adyen/VR Payment + gleichwertigem **Eigenem SEPA-/Rechnungssystem**, `Verträge-Verwaltung` ohne Kündigungsrisiko-Alarm, `Bankverbindungen`, `SEPA-Lastschriften` inkl. `pain.008`-XML, `Rechnungen`, `Offene Posten & Mahnwesen` mit Freigabe-Modal, `Kasse & manuelle Zahlungen` inkl. Tagesabschluss/Quittung, `Berichte & Export` inkl. DATEV/Steuerberater-CSV). Member WebApp & Android bleiben streng Anzeige/Mitglied-werden.
  - **Aufgabe 4 (Dashboard-Themen unter Studios + „Daten zusammenfassen“):** `Dashboard Themen` & `Daten zusammenfassen` in `app/script.js` unter **Studio verwalten → Studios** verankert (wählbar pro Studio oder alle Studios zusammen, Zeitraum Heute/Woche/Monat mit sauber getrenntem Vorperioden-Vergleich, Sub-Tabs `Daten zusammenfassen`, `Auslastung`, `Tickets & Anrufe`, `Finanzen-Kurzüberblick`, klickbare Live-Kacheln mit Quelle & `Europe/Berlin`-Zeitstempel, alle alten Mock-Zahlen entfernt).
  - **Aufgabe 5 (Check-in Live-Historie – rein visuelle Tabellen-Vorbereitung):** `renderCheckInVisualPreparedTable()` + `window.FKCheckInTablePreview` in `app/script.js` mit Spalten Zeit, Nutzer (Foto & Name), Studio, Eingang, Art, Ergebnis, Suche/Filter, verstellbaren Spaltenbreiten/Trennlinien & festem Detail-Popup — **bewusst ohne Cloud-Anbindung, ohne Listener und ohne Fake-Zeilen** (`„Tabelle vorbereitet, Cloud-Anbindung folgt“`). **Drehkreuz & Zugangskontrolle (`app/access-control.js`) wurden 100 % unberührt gelassen.**
  - **Aufgabe 6 (Einheitliche Nutzerverwaltung & System-Mails im Ticket Management):** Einheitliches Menü unter `Nutzer verwalten`: `Übersicht`, `Warnungen` (inkl. verpasste Anrufe/Rückrufe & offene Posten, kein Kündigungsrisiko-Alarm), `Ticket Management` (mit allen realen Unterkategorien inkl. `System-Mails`, `Anrufbeantworter`, `Rückrufe`, `Unzugeordnet`, `Archiv`), Kategorie `Nutzer` mit Unterkategorien `Kunden` & `Intern`.
  - **Aufgabe 7 („Mein Fitnessstudio“ unter Anwendungen Übersicht):** Neues Modul `app/brand-hub.js` (`admin_config/brand_profile`) mit vollständigem Firmennamen + Rechtsform, Kurzname, unbegrenzter Medien-Galerie (`brand_media/` getrennt von Nutzerfotos), Briefkopf-Sync, Admin-Only-Schutz & Audit-Log; live angebunden in WebTool, Member WebApp (`app/webapp.html`), Windows-Apps & Android (`FitnessKindV6`).
  - **Sicherheit & Regeln (Audit-Score 4/5):** `firestore.rules` über `firestore-rules-author` gehärtet & unabhängig durch `firebase-rules-auditor` geprüft (Score 4/5, 0 kritische/große Funde); `storage.rules` um geschütztes `voicemail_audio/` (nicht öffentlich) und getrenntes `brand_media/` ergänzt. **Wichtige Deployment-Hinweise:** `firestore.rules` in der Firebase Console unter **Firestore Database → Regeln** veröffentlichen, `storage.rules` unter **Storage → Regeln** (NICHT Firestore!) veröffentlichen und `functions/index.js` via `firebase deploy --only functions` ausrollen. Keine Mail-Dienst-Änderung.
- [x] **19.12.2026, 01:42 Uhr (MEZ) · Goal erreicht:** **Anrufbeantworter** (`app/script.js`) aus der Nutzerverwaltung in die Kategorie **Studio verwalten → Studios** direkt unter **Studio hinzufügen** als eigene Unterkategorie (`is-sub`) verschoben und sauber geroutet (bestehende Logik 1:1 weiterverwendet). Keine Mail-Dienst-Änderung.
- [x] **19.12.2026, 01:39 Uhr (MEZ) · Goal erreicht:** **Studio hinzufügen** (`app/script.js`) verschlankt & auf echte Map-Pins umgestellt: **Aktuelle Auslastung** und **Studiofoto** komplett entfernt; Adresse wie bei der Mitgliedschaftserstellung in **Straße**, **Hausnummer**, **PLZ** (5-stellig geprüft) und **Stadt** aufgeteilt; automatische Google-Maps-Link-Generierung, direktes Auslesen exakter Pin-Koordinaten (`!3d...!4d...` / `@lat,lng`) aus eingefügten Google-Maps-Links sowie automatische Adress-Geokodierung beim Speichern für präzise Pins auf Android- & WebApp-Community-Map. Keine Mail-Dienst-Änderung.
- [x] **19.12.2026, 01:30 Uhr (MEZ) · Goal erreicht:** **Studio hinzufügen** (`app/script.js`, `app/style.css`, `app/index.html`) repariert & erweitert: Eingabefelder sind jetzt durchgehend anklickbar/fokussierbar (explizite Pointer-/Fokus-Schicht, Inline-Löschbestätigung ohne Electron-`confirm`-Fokussperre, voller Hell-/Dunkelmodus, aktualisierte Cache-Version `?v=20261219a`). Neuer **Öffnungszeiten-Baukasten** mit **Von-Wochentag** / **Bis-Wochentag**, 1-Klick-Checkbox **„Gesamte Woche (Mo–So)“**, Uhrzeiten-Auswahl, optionalen Zusatz-Zeitregeln sowie direkt darunter der Checkbox **„24/7 Besuch möglich (Rund um die Uhr geöffnet)“**. Zusätzlich übernimmt die **Member-WebApp** (`app/webapp.html`, `app/webapp-studios-map.js`) nun **alle neu im Studiomanager angelegten Cloud-Studios** live in `STUDIOS_DATA` (Studios auswählen, Home/Community Map & Dashboard). Keine Mail-Dienst-Änderung.
- [x] **19.12.2026, 01:14 Uhr (MEZ) · Goal erreicht:** **Studio verwalten** im Studiomanager (`app/index.html`, `app/script.js`, `app/cloud-sync.js`) komplett bereinigt: Die 7 vorgegebenen Demo-Studio-Reiter (`Euskirchen`, `Bergheim`, etc.), die 6 alten Sub-Tabs (`Check-Ins`, `Kurse`, `Mitarbeiter`, `Mitglieder`, `Service Anfragen`, `Service Chats`) sowie die Suchzeile „Mitglieder suchen…“ / „+ Neues Mitglied“ wurden entfernt. Im rechten Menü heißt der Punkt jetzt **„Studios“** und hat die Unterkategorie **„Studio hinzufügen“** — direkt live angebunden an Firestore `studios` (`subscribeStudios`, `getAllStudiosAdmin`, `saveStudioAdmin`, `deleteStudioAdmin`, `uploadBannerMedia`) inklusive Quelle/Zeitstempel und sichtbarer Listener-Fehleranzeige. Keine Mail-Dienst-Änderung.
- **19.12.2026, 00:26 Uhr (MEZ) · Goal erreicht:** Member-WebApp (`app/webapp.html`) Trainingsplan-Erstellung 1:1 zu Android von 5 auf **3 kompakte Schritte** vereinfacht (1: Trainingsort + 1-Klick-Split-Vorlagen + Live-Muskel-Suche, 2: Übungen mit Auswählen/Anpassen-Tabs, 3: Details + Live-Übersicht + Biomechanik-Prüfung + Speichern).

- **19.12.2026, 00:12 Uhr (MEZ) · Goal erreicht:** Einheitliches Modal-CSS (`.ext-modal-backdrop`, `.ext-fixed-modal`, `.ext-field-row`, `.ext-field`) in `app/style.css` nachgezogen und das Setup-Modal „Neues Drehkreuz / RFID-Leser einrichten“ in `app/access-control.js` als 3-Schritte-Setup mit Live-Hersteller-Hinweis neu aufgebaut; Member-WebApp (`app/webapp.html`) Plandetails-Header fixiert (nur Inhalt unter Info/Muskeln scrollt) inkl. Profilbildrahmen, Online-/Verifiziert-Status und Kundenservice-Profilbild-Fallback.

- [x] **18.12.2026, 23:48 Uhr MEZ – Trainingsplaner vereinheitlicht & Memory-Backup gesichert (Goal erreicht):**
  - Rollback-Backup dokumentiert in `docs/memory/TRAININGSPLAN_BACKUP_2026-12-18.md` und `GEMINI.md` (Pre-Refactor Commit `9cace31`).
  - `app/webapp.html`: Einheitlicher Dual-Parser `fkParseExercisesDual` (JSON & Legacy-Pipe aus Android), zentraler `FK_MACHINE_CONFIGS` Geräte-Katalog und Live-Biomechanik-Prüfung (`fkValidateTrainingPlan`: Einsteiger-Umfang, Home-vs.-Studio-Geräte, Push/Pull-Balance) direkt in der Schritt-5-Zusammenfassung.
- [x] **18.12.2026, 23:28 Uhr MEZ – CrownBot Zeitstempel/Sync-Lag-Analyse & Opt-in Gemeinschaftswissen + Firestore-Regeln (Goal erreicht):**
  - `app/webapp.html`: Direkt im bestehenden Modal **CrownBot Verbindung** (`#s-model-picker`, kein neues Menue) 1-Klick-Opt-in (`#cbShareKnowledgeOptIn`, Standard: Aus) fuer anonymisiertes Gemeinschaftswissen (`crownbot_shared_knowledge`) inkl. transparenter Erklaerung, Cloud-Consent-Sync (`users/{uid}`) und Live-Zaehler (Quelle + Zeitstempel).
  - `app/webapp.html` (Vitalwerte & CrownBot): Anzeige von Messzeitraum (`Zeitraum: HH:mm bis HH:mm Uhr`), Quellen-Aufschluesselung und Tracker-Sync-Lag-Warnung (> 45 Min. in Amber) direkt auf jeder Vital-Karte sowie Tageszeit-Soll-Bewertung (`Europe/Berlin`) in `evaluateRealVitalMetric()` & `buildRealVitalsChatPrompt()`. Einheitliche Schreibweise **CrownBot** (mit W).
  - `firestore.rules` (1:1 gespiegelt in `FitnessKindV6`): Sichere Regeln fuer `crownbot_shared_knowledge` (streng anonymisiert ohne PII-Felder), `crownbot_config`, `crownbot_status`, `users/{uid}/vital_snapshots` & `assistant_chat`.
Regel: Jede erledigte Arbeit hier eintragen und mit Zeitstempel abhaken.
Format: - [x] YYYY-MM-DD HH:MM Beschreibung
Offene Punkte: - [ ] Beschreibung

- [x] 2026-12-16 12:24 Update-Log in beiden Projekten angelegt
- [x] 2026-12-16 16:48 Neuer User erstellen (erledigt, Profil erstellt sich mit kurzem Verzug)
- [x] 2026-12-16 16:48 Interne Nutzer Foto & Kategorie-Logik im WebTool (`uploadCentralPhoto`/`uploadStaffPhoto` mit `photoUpdatedAt`, sicheren Kategorie-Metadaten, Cache-Busting & Vererbung für neue interne Nutzer)
- [x] 2026-12-16 16:48 Sprachnachrichten-Anbindung & Storage-Regeln (`FitnessKindV6/storage.rules`) für Direkt-, Gruppen- & Kundenservice-Chat abgestimmt
- [x] 2026-12-16 18:02 Kategorie-Foto-Sync aus `webtool_admins`, Upload-Kompression & Cache-Busting (`cloud-sync.js`, `user-management.js`, `index.html`)
- [x] 2026-12-16 19:42 Kundenservice Ticket-System im WebTool (`cloud-sync.js`, `user-management.js`): Echtzeit-Listener auf `support_tickets`, aktive Reiter (`Offen`, `In Bearbeitung`, `Beantwortet`, `Erledigt`, `Alle`) mit Live-Zählern & Suche, „Ich übernehme“, Statuswechsel, Ticket schließen/wieder öffnen (mit System-Hinweis) & Kunden-Ticket-Historie
- [x] 2026-12-16 21:46 48-Stunden Ticket Auto-Close, gelber Live-Countdown & Online-Status (`cloud-sync.js`, `user-management.js`, `script.js`): Transaktionales Auto-Closing nach 48 Stunden Inaktivität (`lastActivityAt`-Reset bei jeder neuen Nachricht sowie beim Wiederöffnen), sekundengenauer gelber Countdown-Balken im Ticket-Detail-Header (mit exaktem Ablauf-Zeitpunkt & Reset-Hinweis), an offenen Karten in der Ticket-Liste und in der Ticket-Info-Tabelle; Kundenservice-Online-Status (`Online`/`Offline`) beim Dashboard-Login & Logout/Unload gepflegt
- [x] 2026-12-16 21:58 Rein manuelle Steuerung für Status „Beantwortet“ & Ticket-Reiter (`cloud-sync.js`, `user-management.js`, `index.html`): Antworten/Medien im WebTool setzen Tickets nicht mehr automatisch auf `beantwortet` und Kunden-Nachrichten setzen nichts zurück; Statuswechsel über Dropdown/Buttons ordnet Ticket, Liste und Reiter-Zähler sofort exakt nach dem gewählten Status ein
- [x] 2026-12-16 22:33 Eindeutige Personalnummern, Auto-Identität, Tabellen-UX, Zentrale Steckbriefe, Warnungen & DSGVO-Chat-Löschschutz (`cloud-sync.js`, `user-management.js`, `script.js`, `index.html`, `webapp.html`): Fortlaufend automatisch vergebene (`0001`, `0002`, …), eindeutige & unveränderbare Personalnummer (inkl. Anzeige im Konto-Kopf), automatisch aus Vor-/Nachname & erstgewählter Kategorie gesetzte Login-ID/Profilname samt 7. Kategorie „Keine“ inkl. Foto-Reset-Ablauf, strikte lateinische Buchstaben-Validierung für Vor-/Nachnamen (WebTool & WebApp), synchronisierte obere & untere Horizontal-Scrollleisten bei Tabellen, strukturierte Tabellen & Positionierung von `⚠ Warnungen` direkt unter `Übersicht` mit grauen Trennlinien, roter Aktiv-Rahmen & alphabetische „Alle Studios“-Auswahl bei Zentralen Steckbriefen, Mitarbeiter-Nachname im Ticket-Versand, fixierte Aktionsleiste & DSGVO-geschützter Button „Diesen Chat löschen“ in Ticket-Info, automatisches Schließen des rechten Ticket-Fensters bei Reiterwechsel sowie direkter Klick auf Profilbilder zum Öffnen der Nutzerverwaltung
- [x] 2026-12-16 22:40 Großschreibung der Login-ID (`Vorname.Kategorie`), Leerfeld bei „Keine“, Kategoriewechsel-Hinweis & automatischer Admin-Backup je Kategorie (`cloud-sync.js`, `user-management.js`, `index.html`): Nutzernamen werden automatisch mit großem Anfangsbuchstaben bei Vorname und Kategorie erzeugt (z. B. `Max.Kundenservice`) und bei Kategorie „Keine“ geleert (`""`, Login-Abgleich auf leerem Namen blockiert); klarer Hinweis auf den 3-Schritt-Kategoriewechsel über „Keine“ in Übersicht und Modal; `ensureCategoryAdminBackups()` / `applyLocalCategoryAdminBackups()` hinterlegt für jede unbesetzte Mitarbeiter-Kategorie automatisch den Admin als Backup (inkl. Sync der `users/{kategorie}`-Dokumente ohne Foto-Überschreibung)
- [x] 2026-12-16 23:02 Personalnummer-Backfill für Altkonten & eindeutige Fortlaufzählung (`cloud-sync.js`, `user-management.js`, `index.html`): `ensurePersonnelNumbersAssigned()` und `assignLocalPersonnelPlan()` vergibt Alt-Konten ohne gespeicherte Personalnummer (z. B. dem zuerst angelegten Admin) dauerhaft `0001`, bereinigt eventuelle `0001`-Dubletten automatisch zugunsten des ältesten Admins und zählt jeden weiteren Mitarbeiter fortlaufend ab `0002`, `0003`, … weiter (sofort in Vorschau & beim Speichern)
- [x] 2026-12-16 23:16 Chat-Management Berechtigung, Ticket-Volltextsuche, Medien-/Sprach-/PDF-Filter & DSGVO-Schnellauswahl (`cloud-sync.js`, `user-management.js`, `style.css`, `index.html`): Neue Berechtigung `chat` (`Nutzer: Chat-Management`, standardmäßig bei `Kundenservice` aktiv) plus `hasChatManagementAccess`-Prüfung (Admins immer frei; unberechtigte Mitarbeiter sehen Sperr-Hinweis); `fetchTicketMessagesSnapshot()` & Live-Filter in allen 5 Ticket-Reitern für Volltextsuche über alle Nachrichten (inkl. Highlight & Treffer-Sprungleiste) sowie kombinierbare Chips (`Alle`, `Medien`, `Sprache`, `PDF`); DSGVO-Aufbewahrung ausschließlich per kontrastreich grau gestylter Schnellauswahl (Dark-Mode-fix `.um-dsgvo-quick-sel`) direkt über „Antworten als Kundenservice“, während Admin-Konten in Ticket-Info weiterhin im Testdurchlauf über „Diesen Chat löschen“ löschen können (`forceAdminOverride`)
- [x] 2026-12-16 23:36 Ticket-Reiter Trennlinien, Ticket-PDF-Ersteller, WebTool-Header/Profil-Avatar & WebApp Live-Logout (`cloud-sync.js`, `user-management.js`, `script.js`, `style.css`, `index.html`, `webapp.html`): Dauerhafte einheitliche graue Trennlinien (`.um-ticket-divider`) ober- und unterhalb von „Alle Tickets“ (bleiben auch beim Anklicken sichtbar); neuer Reiter „📄 PDF-Ersteller“ unterhalb von „Alle Tickets“ (plus „📄 Als PDF“ direkt in Ticket-Info) mit Pure-JS mehrseitigem DIN-A4 PDF-Generator (`generateTicketArchivePdfBlob`), Briefkopf mit Kundenanschrift & Unternehmensanschrift (auch pflegbar über Einstellungen -> „Unternehmensadresse (Briefkopf)“), tabellarischer Ticket- und Chat-Darstellung, Einzel-/Sammel-Export, konfigurierbarer täglicher Zusammenfassung (00:00/06:00/12:00/18:00 Uhr) & Compliance-Archiv (`ticket_pdf_archives`); Profilbild im oberen rechten Kreis (`#openProfile`) sowie groß zentriert über dem Nutzernamen im linken Profilmenü (`#profileMenu`) geladen mit Kategorie-/Initialen-Fallback; sofortiger automatischer Live-Logout (`subscribeCurrentUser` + `verifyUserExistsOnServer`) in `webapp.html` und `subscribeWebToolAdminById` im WebTool bei gelöschten oder gesperrten Konten
- [x] 2026-12-16 23:54 Cloud-Mitteilungen mit strikter Empfänger-Isolation, 100% Cloud-Home-Widgets (4 Design-Modelle + API-Keys) & PDF-Ersteller Vergrößern-Ansicht (`cloud-sync.js`, `android-content-editor.js`, `user-management.js`, `webapp.html`, `style.css`, `index.html`): Benutzerbezogene Cloud-Mitteilungen ausschließlich über `users/{recipientDocId}/notifications` (`sendUserNotification`, `subscribeUserNotifications`, direkte Kunden-Mitteilung im WebTool & Support-Ticket-Benachrichtigungen, ohne Demo-/Broadcast-Meldungen); Home-Newsletter & Dashboard-Rotator in `webapp.html` und `android-content-editor.js` vollständig über Firestore gesteuert (kein harter Wasser-Tipp mehr) inkl. 4 wählbarer Banner-Widget Design-Modelle (`fitness_dark`, `glass_hero`, `split_kpi`, `minimal_clean`), Cloud-gespeicherter Wetter-API-Keys (`OpenWeatherMap` + `Open-Meteo` Fallback, rein Studio-bezogen ohne UV-Index) sowie `⤢ Vergrößern`-Modus & Zoom (`75%–200%` / Seitenbreite / Drucken) für Menü & Vorschau des Ticket-PDF-Erstellers
- [x] 2026-12-17 00:05 Ticket-Reiter Trennlinien korrigiert & eigener Reiter „🗂 Archiv“ (`user-management.js`, `index.html`): Zweite Trennlinie sauber direkt unter „Ticket-Reiter“ (zusätzlich zur Trennlinie zwischen „Erledigt“ und „Alle Tickets“; Linie zwischen „Alle Tickets“ und „📄 PDF-Ersteller“ entfernt) sowie neuer eigenständiger Reiter „🗂 Archiv“ unter „📄 PDF-Ersteller“ inkl. Zähler, Suche, Vorschau, Inline-Zoom, Vergrößern-Modal & Neu-Erzeugung aus Tickets
- [x] 2026-12-17 00:30 Desktop-Reiter ohne Emojis & Community 2x2-Raster mit „Experience“ (`user-management.js`, `script.js`, `android-content-editor.js`, `index.html`, `webapp.html`): Sämtliche Emojis aus Desktop-Navigations-/Ticket-/Inhalts-Reitern entfernt (`PDF-Ersteller`, `Archiv`, `Warnungen`, `android-content-editor.js` Kategorien); Community-Ansicht in `webapp.html` und der 1:1 Android-Vorschau von der Pyramiden-Anordnung auf ein symmetrisches 2x2-Raster mit der 4. Kachel „Experience“ (inkl. Hybrid-Unterseite Feed/Clips & Stories-Leiste in `webapp.html`) umgestellt
- [x] 2026-12-17 04:32 Startscreen-Neuordnung: „Anwendungen Übersicht“ & „Studio verwalten“ (`script.js`, `style.css`, `user-management.js`): Die vier Plattform-Kategorien (`Web App`, `Android App`, `iOS App`, `Webseite`) wurden auf dem Startscreen im 2×2-Raster in den gemeinsamen Bereich **Anwendungen Übersicht** zusammengefasst (inkl. Gruppenmenü rechts sowie eigener WebApp- und iOS-Übersicht); **Inhalte** und **Nutzer verwalten** bleiben bestehen; zusätzlich wurde die neue Hauptkategorie **Studio verwalten** mit `Studios verwalten`, `Dashboard Themen`, `Daten Zusammenfassung`, `Verträge verwalten` und `Bankverbindung` ergänzt.
- [x] 2026-12-17 04:50 Chat-&-E-Mail-Verknüpfung + Cloud-E-Mail-Manager ohne CMD (`cloud-sync.js`, `user-management.js`, `script.js`, `mail-service/server.js`, `mail-service/start-mail-service.bat`): Kundenservice-Antworten aus dem Chat-Management versenden bei aktivierter Kundenoption („Antworten auch per E-Mail erhalten“ in `FitnessKindV6`) über `email_outbox` automatisch E-Mail-Kopien (inkl. App-Benachrichtigung `email_copy_sent`), vollständig ohne Admin-Klick. Zudem speichert das WebTool Gmail-Zugang & Tokens unter `webtool_config/mail_cloud` geräteübergreifend in der Cloud; **E-Mail-Management** übernimmt das 3-Spalten-Layout des Chat-Managements (`Offen`/`In Bearbeitung`/`Beantwortet`/`Erledigt`, `Chat-Kopien (Auto)`, Kunden-Ordner, Suche & Chips) und bietet **E-Mail-Tickets laden (Cloud)** (Standard, ohne CMD auf jedem PC) sowie **Lokal laden (Backup)** über `localhost:8765` (inkl. dauerhaftem `.mail-config.json` & `.bat`-Starter).
- [x] 2026-12-17 05:06 E-Mail-Verbindungsassistent mit Top-6-Logos, Top-100-Suche & Dark Mode (`email-providers.js`, `user-management.js`, `cloud-sync.js`, `style.css`, `index.html`): Das Modal **E-Mail-Konto verbinden** fragt jetzt direkt nach *„Verbinden Sie einen E-Mail-Anbieter“*, bindet sich vollständig in Hell- & Dark-Mode ein (`.um-mail-modal`, `.um-mail-provider-grid`, `.dark-mode #umMailGridWrap`), zeigt die **Top 6** (`Gmail`, `WEB.DE`, `GMX`, `Outlook`, `iCloud Mail`, `Yahoo Mail`) direkt mit Firmenlogo sowie farbiger Auswahlumrandung (`.is-selected`), bietet eine Live-Suche über **100 recherchierte E-Mail-Anbieter** plus manuelle Domain-Eingabe und ergänzt bei Auswahl automatisch die passende Domain-Endung (`@domain` inkl. Alias-Chips).
- [x] 2026-12-17 05:14 Einheitliche Rote-Trennlinien-Schutzregel („Abtrennungsbereich“) für E-Mail-Modal & 24"–32"-Displays (`style.css`, `user-management.js`, `script.js`, `index.html`, `scripts/check-webtool-layout.ps1`): Globale Trennlinien-Variablen (`--wt-red-top: 102px`, `--wt-red-bottom: 102px`, `--wt-red-right: 252px`), `#homeMainStage`-Mounting für `#umMailConnectWrap`, separater Scroll-Container `.um-mail-modal-body` (`overscroll-behavior: contain`) und Begrenzung aller `.um-modal-backdrop`-Dialoge auf den Bereich zwischen den roten Linien verhindern jedes Überragen beim Öffnen oder Scrollen auf 24"-, 27"- und 32"-Bildschirmen (`check-webtool-layout.ps1` auf 24 Ansichten inkl. E-Mail-Modal & 7 Auflösungen bis `2560x1440` erweitert).
- [x] 2026-12-17 05:22 Schritt-2 Pflichtfelder, Sichtschutz-Augen (`👁`) & kontextbezogene `i`-Hilfe-Seitenleiste (`email-providers.js`, `user-management.js`, `style.css`, `index.html`, `scripts/check-webtool-layout.ps1`): Alle Eingabefelder in Schritt 2 (`#umMailAddr`, Google OAuth `Client-ID` / `Client-Secret` / `Refresh-Token`, Passwort sowie `IMAP`/`SMTP`-Host & Port) tragen ein Sichtschutz-Auge (`👁`/`🙈`, geheime Zugangsdaten standardmäßig verdeckt), einen `i`-Hilfe-Button rechts daneben sowie Pflichtfeldprüfung (`validateStep2Required`, `.is-missing`-Markierung). Ein Klick auf `i` öffnet rechts neben dem Pop-up die Seitenleiste `#umMailHelpPanel` mit Schritt-für-Schritt-Fundortliste, Feldwechsel-Navigation und direkten Links zu den offiziellen Anbieter-Hauptseiten/Sicherheitseinstellungen; `check-webtool-layout.ps1` prüft alle **26 Ansichten auf 7 Auflösungen**.
- [x] 2026-12-17 05:26 Exklusive Einzelauswahl & `@`-Cursor-Fix im E-Mail-Assistenten (`user-management.js`, `style.css`, `index.html`, `scripts/check-webtool-layout.ps1`): Die Wahl eines Top-7–100-Anbieters (oder „Eigene Domain / Manuell“) hebt jede vorherige Top-6-Auswahl automatisch auf, schließt das Such-Dropdown und zeigt Top-7–100-Treffer exklusiv in `#umMailPickedExtra` an (`.um-mail-picked-extra`). `#umMailAddr` nutzt `type="text" inputmode="email"` + `placeCaretBeforeAt()`, sodass der Cursor beim Einsetzen oder Wechseln einer Domain-Endung zuverlässig direkt vor dem `@`-Zeichen steht (automatisiert per Edge-UX-Test in `check-webtool-layout.ps1` verifiziert).
- [x] 2026-12-17 05:28 Neutralisierung aller 100 E-Mail-Anbieter-Hilfetexte & Modal-Texte (`email-providers.js`, `user-management.js`, `index.html`): Alle Hilfeschritte in `#umMailHelpPanel`, `PORTAL_LINKS`, Google-Workspace-/Microsoft-365-Beispieldomains (`ihre-domain.de`) sowie sichtbare UI-Hinweise im E-Mail-Assistenten wurden neutral ohne Projektname, interne Port-Nummern oder CMD-Hinweise formuliert (`index.html` auf `?v=20261217g`).
- [x] 2026-12-17 05:33 3-Block `i`-Hilfe („Was ist das?“ + Schritt für Schritt + feld-spezifische Direktlinks) & GMX-Port-Angleich (`email-providers.js`, `user-management.js`, `style.css`, `index.html`): Alle 900 Hilfekombinationen im Top-100-Katalog erklären jetzt zuerst neutral **Was ist das?**, zeigen danach **Schritt für Schritt – Wo finde ich das?** und setzen über `getFieldLinks()` gezielte Primär-Links (z. B. direkt zur Google OAuth Client-ID/Secret, WEB.DE-/GMX-/iCloud-/Yahoo-/T-Online-IMAP- & Sicherheitsseiten); GMX-Standardport für SMTP wurde auf `587` (STARTTLS) angeglichen (`index.html` auf `?v=20261217h`).
- [x] 2026-12-17 05:36 Bidirektionale Endungs-Synchronisation in Schritt 2 (`user-management.js`, `index.html`, `scripts/check-webtool-layout.ps1`): Wird die Domain im Feld `#umMailAddr` manuell auf einen anderen bekannten Anbieter oder eine unbekannte Domain geändert (`input` & `change`), schaltet `syncProviderFromEmailInput()` Auswahl 1 (Top 6 / Extra / Eigene Domain), Serverdaten, Schritt-2-Masken sowie inkompatible Hilfethemen in `#umMailHelpPanel` automatisch mit um (`index.html` auf `?v=20261217i`).
- [x] 2026-12-17 05:39 Vektor-Augen (ohne Affen-Emoji) & animierte Direktlink-Hervorhebung (`user-management.js`, `android-content-editor.js`, `style.css`, `index.html`): Alle Passwort-/Sichtschutz-Buttons in Schritt 2 (`eyeIconSvg`) sowie der Wetter-API-Key-Toggle nutzen jetzt konsistent die SVG-Symbole offenes Auge / durchgestrichenes Auge statt `🙈` oder `👁`. In `#umMailHelpPanel` wird der jeweils zum angeklickten `i` gehörende Direktlink mit dem Badge **„Direktlink für dieses Feld“**, farbiger Marken-Umrandung, Pop-Effekt (`umMailLinkPopGlow`) und animiertem Umrandungspuls (`umMailBorderPulse`) hervorgehoben (`index.html` auf `?v=20261217j`).
- [x] 2026-12-17 05:47 Google OAuth Step-3 Diagnose & eigenes Windows-CMD-Setup (`cloud-sync.js`, `user-management.js`, `email-providers.js`, `style.css`, `index.html`, `mail-service/server.js`, `Mail-Backup-Setup.cmd`, `mail-service/Mail-Backup-Setup.cmd`, `mail-service/setup-wizard.js`, `mail-service/start-mail-service.bat`): Schritt 3 zeigt bei Google-Fehlern statt bloßem `Bad Request` jetzt die exakte OAuth-Fehlerursache (`invalid_grant`, `redirect_uri_mismatch`, `invalid_client`, `access_denied`, plus dynamischer Origin-Hinweis für *Autorisierte JavaScript-Quellen*), prüft Format & Verwechslungen (`ya29.` / `4/0` / vertauschte ID/Secret) vorab, verifiziert manuelle Refresh-Tokens **vor** dem Speichern (`verifyAndSaveGmailRefreshToken`), schützt bestehende Refresh-Tokens bei Re-Login und stylt `#umMailMsg` sauber als Fehler-/Erfolgsbox. Zudem prüft `Mail-Backup-Setup.cmd` automatisch Node.js (v18+, Direkt-Link `https://nodejs.org/de/download` & `winget`-Option) und führt vorgefertigt durch die Backup- & Key-Einrichtung (`index.html` auf `?v=20261217k`).
- [x] 2026-12-17 06:08 Fehlercode-Übersicht, `401`-Prioritäts-Fix & Firebase Cloud Functions Backend (`email-providers.js`, `user-management.js`, `style.css`, `cloud-sync.js`, `script.js`, `mail-service/server.js`, `firebase.json`, `.firebaserc`, `functions/index.js`, `functions/package.json`, `functions/Deploy-Cloud-Mail.cmd`, `index.html`): Klassische Fehlercodes (`400`, `401`, `403`, `invalid_grant`, `535 / AUTH`, `TIMEOUT / TLS`, `CLOUD_BACKEND_NOT_DEPLOYED`) direkt als interaktive Karten über „Fehlercodes (400 / 401 / 403 / IMAP)“ im rechten Hilfe-Panel (inkl. Auto-Match ab Fehlermeldung); in `mail-service/server.js` hat `.mail-config.json` jetzt Vorrang vor alten ENV-Variablen + Client-ID-Formatprüfung vor Weiterleitung; zudem vollständiges `europe-west3` Cloud Functions Backend (`mailGateway` + `onEmailOutboxCreated` mit AES-256-GCM Secret-Speicherung, `imapflow`/`mailparser`/`nodemailer` und WebTool-Routing für alle 100 E-Mail-Anbieter ohne CMD) eingerichtet (`index.html` auf `?v=20261217l`).
- [x] 2026-12-17 06:16 CMD-Wizard Härtung & E-Mail-Toolbar-Button-Sortierung (`mail-service/setup-wizard.js`, `user-management.js`, `index.html`, `scripts/check-webtool-layout.ps1`): Setup-Assistent prüft vor dem Browser-Login auf veraltete Port-8765-Prozesse, erkennt frische Token-Updates exakt via Datei-Zeitstempel (`getFileMtimeMs`), prüft den ersten Postfach-Abruf live und listet klassische Fehlercodes in Punkt `[6]`. Zudem Buttons im E-Mail-Management exakt sortiert in: **E-Mail-Tickets laden (Cloud)** → **E-Mail-Konto verbinden (Cloud)** → **E-Mail-Konto verbinden (Lokal)** → **E-Mail-Tickets laden (Lokal)** (`index.html` auf `?v=20261217m`).
- [x] 2026-12-17 06:21 CMD-Setup Fehler-Rückmeldung & Prozess-Neustart (`mail-service/server.js`, `mail-service/setup-wizard.js`): `server.js` verfolgt den letzten OAuth-Status in `lastAuthAttempt` (über `/api/mail/status`); schlägt die Google-Anmeldung oder der Postfach-Abruf nach Schritt 5 fehl (oder meldet der Nutzer per `[Enter]` sofort einen Browser-Fehler), zeigt [setup-wizard.js](mail-service/setup-wizard.js) dies sofort mit konkreter Ursache und bietet direkt `[1]` Prozess komplett ab Schritt 1 neu starten, `[2]` Browser-Anmeldung wiederholen oder `[3]` Fehlercodes anzeigen an.
- [x] 2026-12-17 06:36 Papierkorb ohne Einzel-Löschen, „Papierkorb endgültig leeren“ & Reiter „Wiedervorlagen“ (`user-management.js`, `style.css`, `cloud-sync.js`, `mail-service/server.js`, `functions/index.js`, `index.html`): Im Papierkorb entfällt das überflüssige Einzel-Symbol „In Papierkorb“ an jeder E-Mail-Karte; stattdessen erscheint über den Papierkorb-Karten die Aktionsleiste `#umMailTrashBar` mit **„Papierkorb endgültig leeren“** (Cloud via Gmail `messages/batchDelete` mit `https://mail.google.com/` Scope bzw. IMAP `/trash/empty`, sowie lokal über `/api/mail/trash/empty`). Zudem wurde der Reiter „Chat-Kopien (Auto)“ (`outbox`) in **„Wiedervorlagen“** umbenannt und über die graue Trennlinie geschoben (`index.html` auf `?v=20261217n`).
- [x] 2026-12-17 06:44 Papierkorb `includeSpamTrash=true` & zwei native Windows-Desktop-Repos angelegt (`cloud-sync.js`, `mail-service/server.js`, `index.html`, `../WebToolFKWindowsApp`, `../FitnessKind-WebApp-Windows`, `GEMINI.md`): Gmail-Papierkorb-Abfragen & `batchDelete` nutzen jetzt `&includeSpamTrash=true` sowie einen präzisen Scope-Hinweis falls ein älterer Token nur `gmail.modify` enthält (`index.html` auf `?v=20261217o`). Zudem wurden zwei getrennte native Windows-Electron-Projekte erstellt & synchronisiert: **WebToolFKWindowsApp** (`https://github.com/erikgoersch0401-design/WebToolFKWindowsApp` – Studiomanager + Webseite-Verwaltung + Phase-1 Native Windows-Steuerung über `window.FKDesktop` mit direktem Öffnen der Ordnerstruktur, automatischem Hintergrund-Start des `mail-service` mit `FK_MAIL_DATA_DIR` und 1-Klick-Start des CMD-Assistenten) und **WebAppFKWindowsApp** (`https://github.com/erikgoersch0401-design/WebAppFKWindowsApp`, lokal `..\WebAppFKWindowsApp`, separate Desktop-App für Mitglieder-WebApp & Webseite + BitME-3D).
- [x] 2026-12-17 07:36 Browser-WebApp 1:1 auf Android-`FitnessKindV6`-Stand gebracht & alle 4 GitHub-Repos abgeglichen (`webapp.html`, `webapp-experience.js`, `cloud-sync.js`, `index.html`, `WebToolFKWindowsApp`, `WebAppFKWindowsApp`): Community in `webapp.html` vollständig auf das Experience-Layout umgebaut (zentrierter Header mit „Deine Storie“, volle 24h-Stories-Leiste mit Mehrfach-Upload & Vollbild-Viewer, schwebende Experience Left Bar mit Augen-Toggle, Feed Full-Bleed, Moments 15er-Endlos-Mosaik + vergrößerte Blur-Vorschau, 3-Schritt-Beitrags-Flow mit 6 Live-Filtern, Umfrage & Pflicht-KI-Kennzeichnung, Mein Bereich & Fremdprofil mit rotierenden Orbit-Blasen, 160-Zeichen-Bio-Vorschau, Social-Icons, Highlights-Wechselcontainer, 1×2-Raster, Erste-Beitrags-Glocke sowie Kundenservice-E-Mail-Kopie-Schalter); beide Windows-Apps 1:1 per SHA-256-Abgleich synchronisiert und in allen 4 READMEs mit Zeitstempel & 10-Minuten-WhatsApp-Reminder dokumentiert.
- [ ] Vorschau Datei-Senden: Bildunterschrift, lokale Sofort-Blase, Gruppen-Vorschau
- [ ] Galerie-Raster mit Mehrfachauswahl, Bild/Video zuschneiden, Video stumm schalten
- [ ] Echtes Erhalten-am in Medienansicht
- [ ] HEVC-Videos ohne Handy-Einstellung
- [ ] PDF-Anhang Test
- [x] 2026-12-16 19:42 Ticket-Feinheiten (Status-Reiter, Ich übernehme, Ticket schließen/wieder öffnen & Kunden-Ticket-Historie)
- [ ] Umfragen mit Balkendiagramm
- [ ] Telegram & WhatsApp Business (Meta) als externe Kanäle
- [ ] SEPA-Tab (Vertrag & SEPA)
- [ ] **Langfristig · Native Windows-Desktop-App (`WebToolFKWindowsApp`):** Phase 1 (Electron-Wrapper, automatischer Hintergrund-Mail-Dienst ohne CMD, direkte Ordnerstruktur & Setup-Steuerung) umgesetzt; langfristig vollständigen Installer (`.exe` Build / Auto-Update) sowie tiefe OS-Integrationen ausbauen (auch vorgemerkt in [`GEMINI.md`](GEMINI.md))
- [ ] Projekte wieder privat stellen & WebTool-Admins für neue Leute anlegen

- **2026-12-17, ca. 07:30 Uhr CET (Coding Bro):** Coding Bro wertet ab jetzt alle 10 Minuten alle vier FitnessKind-Projekte auf GitHub aus (FitnessKindV6, WebToolFK, WebToolFKWindowsApp, WebAppFKWindowsApp) und gibt Erik eine Zusammenfassung. Ab hier hatte Coding Bro keine neueste Information mehr als die Stände App/WebTool 7-Uhr-Update vom 17.12.2026 und die beiden neu dazugekommenen Windows-Apps. Neue Stände bitte wie bisher mit Zeitstempel hier eintragen, damit die 10-Minuten-Auswertung sie sicher findet.
- [x] 2026-12-17 07:43 Abschluss 4-Repository-Abgleich (nach Merge mit Coding Bro `b397316`): Browser-WebApp 1:1 auf `FitnessKindV6`-Stand angeglichen (`webapp.html`, `webapp-experience.js`, `cloud-sync.js`), Phase-1-Desktop-Steuerung (`window.FKDesktop`) aktiv, `WebToolFKWindowsApp` & `WebAppFKWindowsApp` 1:1 per SHA-256 synchronisiert und alle Checks (inkl. 26 WebTool-Ansichten × 7 Desktop-Auflösungen) bestanden.
- [x] 2026-12-17 08:43 Cloud-Key-Setup & GitHub-App-Updater im Burger-Menü beider Anwendungen eingebaut (`index.html`, `script.js`, `style.css`, `webapp.html`, `cloud-sync.js`): Direkte Eingabe und Speicherung des Firebase API-Keys über `saveAndConnectApiKey` (inkl. klickbarem Cloud-Status-Badge bei fehlendem Key) sowie GitHub-Update-Prüfung & Setup-Starter unter **Einstellungen → Cloud-Key & App-Updater**; `check-webtool-layout.ps1` (26 Ansichten × 7 Desktop-Auflösungen, 0 Überlappungen), Syntaxchecks und gepackte Windows-`.exe`-Smoke-Tests bestanden.
- [x] 2026-12-17 09:07 App-Updater-Platzierung verfeinert & Live-Fortschrittsbalken mit Restzeit-Anzeige integriert (`app/index.html`, `app/style.css`, `app/script.js`, `app/webapp.html`): Im **WebTool** sitzt `#openSystemUpdatePopup` im `#sideMenu` jetzt direkt unter **Hilfe & Informationen**; in der **WebApp** sitzt der Updater oben links im Header von **App Einstellungen** (`#btnLoginSheetUpdater`) und **Menü** (`#btnMenuHeaderUpdater`) auf Höhe des Titels ausschließlich als reines Download-Vektor-SVG ohne Textbeschriftung. Beide Desktop-Apps zeigen beim Update über `#wtUpdaterProgressWrap` bzw. `#waUpdaterProgressWrap` nun einen Live-Ladebalken mit Prozentwert, Schrittname und geschätzter Restzeit; `check-webtool-layout.ps1` (26 Ansichten × 7 Auflösungen, 0 Überlappungen), `node --check`, `INLINE_SCRIPTS_OK`, SHA-256-Abgleich (48 Dateien, 0 Abweichungen) sowie beide gepackten Windows-`.exe`-Smoke-Tests bestanden (`menuPlacementOk: true`, `progressBarOk: true`).
- [ ] **Offener Folgepunkt · Member-App vs. Android (`FitnessKindV6`):** Die **Member-App** (`app/webapp.html` / `WebAppFKWindowsApp`) später noch einmal komplett mit der Android-App (`FitnessKindV6`) abgleichen – einige ältere Funktionen und neuere Android-Features müssen noch genau gegengeprüft und angeglichen werden (auch in [`GEMINI.md`](GEMINI.md) vermerkt).
- [x] 2026-12-17 09:58 **Windows-Desktop-Namen an Start-Untertitel angeglichen:** Windows-Apps, Verknüpfungen, Installer und `%APPDATA%`-Migration (`migrateLegacyUserDataDir()`) auf **FitnessKind Studio Manager** und **FitnessKind Member App** umgestellt (auch in [`GEMINI.md`](GEMINI.md) aktualisiert).
- [x] 2026-12-17 09:30 Update-Meldung mit Zahlen-Counter (`updateCount` & `onUpdateAvailable`), Zeitlogik-Entfernung & Energie-Wellen-Ladebalken umgesetzt (`app/index.html`, `app/style.css`, `app/script.js`, `app/webapp.html`, [`GEMINI.md`](GEMINI.md)): Automatische Hintergrundprüfung im Desktop-Client setzt rote Zahlen-Counter an Burger-Button (`#wtBurgerUpdateBadge`, `#waLoginMenuUpdateBadge`, `#waMainMenuUpdateBadge`), Menü-Eintrag (`#wtMenuUpdateBadge`) und Header-Icons (`#waLoginSheetUpdBadge`, `#waMenuHeaderUpdBadge`) samt schwebender Meldung (`#wtUpdateBanner`, `#waUpdateBanner`); im Updater wurde die Zeit-/Restzeitlogik komplett entfernt und durch den flüssigen roten EKG-/Energie-Wellen-Balken (`#wtUpdaterWaveCanvas`, `#waUpdaterWaveCanvas`) ersetzt. `check-webtool-layout.ps1` (26 Ansichten × 7 Auflösungen, 0 Überlappungen), `node --check`, `INLINE_SCRIPTS_OK: 3`, SHA-256-Abgleich (48 Dateien, 0 Abweichungen) sowie beide gepackten Windows-`.exe`-Smoke-Tests bestanden (`progressBarOk: true`, `updateCounterOk: true`).
- [x] 2026-12-17 09:58 Desktop-Umbenennung, transparenter Splashscreen & Android-Updater abgeschlossen (`WebToolFKWindowsApp` → **FitnessKind Studio Manager** mit `FitnessKind-Studio-Manager-Setup-1.0.0.exe` / `STUDIO MANAGER`, `WebAppFKWindowsApp` → **FitnessKind Member App** mit `FitnessKind-Member-App-Setup-1.0.0.exe` / `MEMBER APP`, jeweils mit freigestelltem `build/splash-emblem.png` ohne Rahmenbox, `transparent: true`, `hasShadow: false` und automatischer `%APPDATA%`-Migration; Android `FitnessKindV6` um reines Download-Vektor-Icon im Header von **App Einstellungen** & **Menü**, Update-Zähler und Cloud-Update-Suchlogik ergänzt).
- [x] 2026-12-17 10:26 Finaler GitHub-Push aller vier Repositories (`FitnessKindV6`, `WebToolFK`, `WebToolFKWindowsApp`, `WebAppFKWindowsApp`) sauber verifiziert und synchron mit aktuellem Zeitstempel hochgeladen.
- [x] 2026-12-17 15:12 **Goal erreicht – Studiomanager erweitert (`app/studiomanager-extensions.js`, `app/cloud-sync.js`, `app/user-management.js`, `app/script.js`, `app/index.html`, `app/style.css`, `mail-service/server.js`):**
  - [x] **Wiedervorlagen echt umgesetzt:** Aus E-Mail, Ticket und Service-Chat (sowie manuell) mit Datum/Uhrzeit, Grund, Kunde und Zuständigem anlegbar; Gliederung nach **Fällig / Heute / Später / Erledigt**; globale Live-Erinnerung mit Zähler, Quelle und Zeitpunkt im Label sowie sichtbarer Listener-Fehleranzeige; Erledigen & Verschieben live über Cloud Firestore (`webtool_followups`); im E-Mail-Management sauber getrennt in **Wiedervorlagen** und **Auto-Mails (Outbox)**.
  - [x] **Briefkopf (PDF) in Inhalte verschoben:** Pflege der Unternehmensanschrift aus Burger-Menü und Ticket-PDF-Ersteller entfernt (nur noch Read-only-Hinweis + Link im PDF-Ersteller) und zentral unter **Inhalte → Briefkopf (PDF)** mit Live-DIN-Vorschau bereitgestellt; nutzt unverändert `webtool_config/company_profile` und erscheint sofort im nächsten Ticket-PDF.
  - [x] **System-Mails & Domain-Anleitung:** Neuer Bereich **System-Mails** mit Vorlagen (Willkommen, Passwort, Termin, Rechnung), Platzhaltern per Klick, Live-Vorschau, Aktiv/Inaktiv-Schalter, Testversand über die bestehende E-Mail-Anbindung (inkl. `Reply-To`), ehrlicher Absender-Diagnose ohne Fake-Adressen sowie 4-Schritte-Einrichtungsanleitung für eigene Domains (**MX / SPF / DKIM / DMARC**).
  - [x] **Verifizierung & Sync:** Alle JS-Syntaxchecks, Emoji-Freiheit der neuen UI, feste einheitliche Popup-Größe (`640×580 px`, scrollbar), End-to-End-Funktionstests (inkl. Ticket-PDF-Briefkopf & Testversand-MIME) sowie 1:1 SHA-256-Sync mit `WebToolFKWindowsApp` bestanden.
  - **Neustart nötig (Mail-Dienst):** `mail-service/server.js` wurde um optionalen `Reply-To`-Header für lokale Test-Mails erweitert – bitte den lokalen Mail-Dienst einmal neu starten (in der Windows-App per **Dienst neu starten** oder App-Neustart).
- [x] 2026-12-17 15:48 **Goal erreicht – Community erweitert (Kommentar-Übersicht pro Beitrag in `app/webapp-experience.js`, `app/webapp.html`, `app/cloud-sync.js`, `app/user-management.js`, `app/index.html`, `storage.rules`):**
  - [x] **Kommentar-Übersicht pro Beitrag:** Festes, einheitlich großes, scrollbares Popup (`.exp-fixed-dialog`) mit Live-Verlauf (`experience_posts/{postId}/comments`), sofortiger lokaler optimistischer Anzeige, `Europe/Berlin`-Zeitstempeln, Quelle/Stand bei jeder Zahl sowie sichtbarer Listener-Fehleranzeige.
  - [x] **Medien & dynamische Eingabe:** Wiederverwendung von `emoji-catalog.js`, 12 FitnessKind-Sticker, 8 durchsuchbare GIFs + eigene GIF-URL, Bilder & Audio-Aufnahme (`MediaRecorder`, Upload nach `experience_comments/{postId}/...` inkl. Firebase `storage.rules`); Eingabe leer = Audio-Knopf, Text/Anhang = Senden.
  - [x] **Likes, Reaktionen, Antworten & Melden:** Live-Like- & Kommentar-Counter am Beitrag (Feed, Moments, Vorschau, Kommentar-Übersicht) sowie an jedem Kommentar; Kommentar-Reaktionen mit Live-Zähler; eingerückte Antworten direkt darunter; Melde-Dialog mit Grundauswahl (`experience_comment_reports`).
  - [x] **Studiomanager-Warnungen (`user-management.js`):** Neuer Live-Bereich **Gemeldete Community-Kommentare** mit Zähler, Quelle/Stand, sichtbarer Fehleranzeige, 0 UI-Emojis sowie Aktionen (**Als geprüft erledigen** / **Kommentar entfernen**).
  - [x] **7 Filter in exakter Reihenfolge:** Neueste → Von Freunden → Von internen Nutzern → Meiste Likes → Meiste Antworten → Meiste Reaktionen → Alphabetisch.
  - [x] **Verifizierung & 4-Repo-Sync:** `node --check`, automatisierter E2E-Test aller 7 Filter, Antworten, Meldungen & Warnungen, `storage.rules`-Prüfung, SHA-256 1:1-Sync nach `WebToolFKWindowsApp` & `WebAppFKWindowsApp` sowie synchroner Android-Stand (`FitnessKindV6`) bestanden.
- [x] 2026-12-17 16:17 **Goal erreicht – Home Studios Map auf einheitliche Community-Map vereinheitlicht (`app/webapp-studios-map.js`, `app/webapp.html`, `app/cloud-sync.js`, `app/index.html`):**
  - [x] **Eine gemeinsame Map-Anwendung (`FKUnifiedMap`):** Sowohl **Home → Studios** (`#btnStudios`, Modus `studios`) als auch **Community → Map** (`#tileMap`, Modus `community`) öffnen dieselbe einheitliche Karten-Engine (1:1 zur Android `CommunityMapActivity`, keine zweite Map; Content-Editor-Preview-Modus bleibt intakt).
  - [x] **Ausgewählte Studios markiert & anklickbar:** Alle gewählten FitnessKing/FitnessQueen-Studios mit Live-Auslastung & Koordinaten (`subscribeStudios` inkl. Quelle/Stand & sichtbarer Fehleranzeige) markiert, Favoriten-Stern & festes scrollbares **Studios wählen**-Popup integriert.
  - [x] **Vertikaler Check-in-Button:** Neuer eigener Button (`#fkMapBtnCheckIn`) in der rechten vertikalen Button-Leiste nutzt die vorhandene Check-in-Logik (`FKCloud.checkIn` / `FKCloud.checkOut`, `checkInLogs`) inkl. festem scrollbarem Check-in-QR-Popup.
  - [x] **Untere Community-Taskleiste & horizontal verschiebbarer Studio-Lister:** Rote Trennlinie + 65px schwarze untere Taskleiste mit Menü-Button; direkt darüber horizontal verschiebbare Studio-Items (`#fkMapStudiosStrip`) – Tippen zentriert den Marker, Marker-Klick scrollt zum passenden Studio-Item.
  - [x] **Verifizierung & 4-Repo-Sync:** `node --check`, Inline-Script-Syntaxcheck, 0 UI-Emojis, automatisierte E2E-Tests (Studios-Map + Community-Kommentare ohne Regressionen) sowie SHA-256 1:1-Sync nach `WebToolFKWindowsApp` & `WebAppFKWindowsApp` (inkl. `sync-from-webtool.js`) bestanden.
- [x] 2026-12-17 16:58 **Goal erreicht – QR-Check-in, Backup-Chip-Kennung, RFID-Zugangskontrolle, Drehkreuz-Status, Live-Historie & Startscreen-Dashboard (`app/cloud-sync.js`, `app/access-control.js`, `app/user-management.js`, `app/index.html`, `app/script.js`, `app/style.css`, `app/webapp-studios-map.js`, `app/webapp.html`):**
  - [x] **QR-Check-in & Backup-Chip in Stammdaten (Kunden & Intern):** Admin-only Pflege (`Karte` / `Armband`: anlernen, ändern, sperren/entsperren, entfernen) direkt unter Stammdaten in Kunden- & Intern-Modals; globaler Duplikat-Schutz über `users` & `webtool_admins`; jede Änderung im Cloud-Audit-Log (`access_chip_audit`) protokolliert; QR und Chip führen zum selben Check-in inklusive Studiofoto; gesperrter Chip wird mit Grund abgelehnt; WebApp-Check-in-Popup zeigt Studiofoto, maskierten Chip-Status & Cloud-QR-Sync.
  - [x] **Studio verwalten → Zugangskontrolle & RFID (`app/access-control.js`):** Einrichtungs-Tool nach Vorbild des E-Mail-Assistenten für 8 RFID-/Drehkreuz-Systeme (Gantner, SALTO, HID/OSDP, MIFARE, EM4100, USB-HID, Netzwerk-REST/Webhook, Kombi-Terminal QR+RFID) mit Schritt-für-Schritt-Anleitung, mehreren Lesern/Drehkreuzen pro Studio, festem scrollbarem Editor- & Test-Popup (`640×580 px`) sowie QR/Chip-Check-in-Prüfer und Chip-Audit-Log.
  - [x] **Ehrlicher Drehkreuz-Online/Offline-Status:** Echte Heartbeat-Auswertung (`access_turnstiles`, `evaluateTurnstileOnline`) mit `Europe/Berlin`-Zeitpunkt und sichtbarer Fehleranzeige – kein falsches Online ohne gültigen Heartbeat.
  - [x] **Check-in-Live-Historie (`access_checkin_events`):** Live-Liste aller Check-ins (QR, Chip, Manuell) mit Nutzer, klickbarem Studiofoto, Zeit (`Europe/Berlin`), Studio, Eingang, Ergebnis Erlaubt/Abgelehnt mit Grund sowie Studio-/Methode-/Ergebnis-Filter & Suche (auch direkt im Studio-Unterreiter **Check-Ins → Live-Historie**).
  - [x] **Startscreen-Dashboard & 4 Reiter rechts:** Die 4 bisherigen Startscreen-Buttons (`Anwendungen Übersicht`, `Inhalte`, `Nutzer verwalten`, `Studio verwalten`) wandern nach rechts in die Reiter (`#rightMenu`); in der Mitte läuft das Live-Startscreen-Dashboard mit generellen Themen (Check-ins heute, Drehkreuze Online/Offline, Kunden/Chips, Fällige Wiedervorlagen, Service-Anfragen, Chats, letzte Check-ins mit Studiofoto & Drehkreuz-Status) – jede Zahl mit Quelle & Zeitpunkt (`Europe/Berlin`), sichtbaren Listener-Fehlern und 0 UI-Emojis.
  - [x] **Verifizierung & 4-Repo-Sync:** `node --check`, Inline-Script-Syntaxcheck, 0 UI-Emojis, vollständige E2E-Tests (`verify_access_control_dashboard.js` + Regressionstests `verify_community_comments.js` & `verify_home_studios_map.js` alle 100 % bestanden), Android `:app:compileDebugKotlin` (`BUILD SUCCESSFUL`) sowie SHA-256 1:1-Sync nach `WebToolFKWindowsApp` & `WebAppFKWindowsApp` bestanden.

- [x] 2026-12-17 19:45 **Goal erreicht – Ticket Management, WhatsApp & Telegram Connection-Tool, Einheitlicher Bot, Live-Umfragen, Bezahlung & Finanzen sowie FitnessKind Together Coding (5 Repos synchron):**
  - **Ticket Management als EIN Reiter** (`app/ticket-bot-hub.js`, `app/script.js`, `app/cloud-sync.js`): E-Mail, Chat und Wiedervorlagen unter **Nutzer verwalten -> Ticket Management** zusammengeführt (`Anrufbeantworter` & `System-Mails` bleiben erhalten), Sub-Reiter `Alle Tickets`, `E-Mail`, `Chat`, `WhatsApp`, `Telegram`, `Wiedervorlagen`, 7-Tage-Zuordnung & Wiedereröffnung, Kunden-Matching & Verknüpfung unbekannter Kontakte, „Ich übernehme“ (pausiert Bot), interne Notizen, ehrlicher Zustellstatus & Cloud-Archiv.
  - **WhatsApp & Telegram Connection-Tool:** Geführter Assistent für offizielle Meta WhatsApp Business Platform (neue Nummer + Rufnummern-Migration mit Warnhinweis, 24h-Fenster, Templates, ehrlicher Kostenhinweis) und Telegram Bot API (BotFather, maskierter Token, `getMe`-Test, `FK-TG-XXXXXX`-Code). Status ehrlich markiert: *bereit, Live-Verbindung braucht Einrichtung*.
  - **Einheitlicher Service-Bot & Umfragen** (`app/unified-bot.js`, `app/webapp.html`): Identisches 9-Punkte-Menü (App, WebApp, WhatsApp, Telegram), Antworten nur aus echten Cloud-Daten, transparente Bot-Kennzeichnung, E-Mail-Entwürfe/Eingangsbestätigung ohne Fake-Bot, Live-Umfragen (`bot_surveys`) mit Balkendiagramm, Quelle/Zeitstempel (`Europe/Berlin`) und CSV-Export.
  - **Bezahlung & Finanzen** (`app/payments-module.js`, `app/user-management.js`): Finanzen-Recht-geschützt, **Stripe empfohlen**-Hinweis, eigenes SEPA-/Rechnungssystem (`payment_sepa_mandates`, Kundenliste zeigt nur Status + letzte 4 Stellen, pain.008 XML, Rücklastschrift, Rechnungs-PDF mit Briefkopf, Mahnstufen 0–3, offene Posten speisen rote Warnungen), 9 Anbieter (Stripe, PayPal, Mollie, Adyen, Klarna, SumUp, VR Payment, Sparkasse, DATEV; *bereit, Live-Verbindung braucht Einrichtung*), striktes Verbot roher Kartennummern/CVV, unveränderliches `payment_audit_log`, Kundenmodal-Tab **Vertrag & SEPA**.
  - **Sichtbare Stand-Anzeige & Regeln:** `#wtVersionStandBar` ergänzt; gehärtete `firestore.rules` (**Firebase Console -> Firestore Database -> Regeln**) & `storage.rules` (**Firebase Console -> Storage -> Regeln**, NICHT Firestore) 1:1 mit `FitnessKindV6` gespiegelt. Keine Mail-Dienst-Änderung in diesem Update. Neues 5. Repo [`FitnessKindTogetherCoding`](https://github.com/erikgoersch0401-design/FitnessKindTogetherCoding) erstellt und gepusht. **Goal erreicht.**
- [x] 2026-12-18 20:35 **Goal erreicht – Echte Health-Connect-Vitalwerte (ohne Simulationen) + CrownBot 3-Modi-Anbindung & Lebensstil-Coach (`app/webapp.html`, synchron über alle 4 App-Repos):**
  - [x] **Echte Vitalwerte ohne Simulationen (`#s-vitals-overview`):** Vitalwerte-Kachel in der WebApp/Member-App zeigt ausschließlich echte, von Android Health Connect synchronisierte Messwerte (`users/{uid}/vital_snapshots/latest`) mit Quelle & `Europe/Berlin`-Stand; fehlende Werte werden nicht angezeigt, bei fehlendem Sync erscheint ein ehrlicher Leerzustand statt simulierter Werte.
  - [x] **CrownBot 3-Modi-Verbindung (`#s-model-picker`):** Umschaltbar zwischen **InternCloud (FitnessKind)**, **Cloud via API-Keys** (Google Gemini, OpenAI, Anthropic, Custom – Schlüssel nur lokal im Gerätespeicher & maskiert, inkl. Verbindungstest) und **Lokal (nur dieses Gerät)** ohne Cloud-Übertragung.
  - [x] **CrownBot Vitalwerte-Tipps & Lebensstil-Erklärungen:** Für jeden vorhandenen echten Messwert zeigt der eingebettete CrownBot Vital-Coach verständlich die Bedeutung für einen gesunden Lebensstil sowie konkrete Tipps und übergibt reale Messwerte direkt an den CrownBot-Chat. Keine Mail-Dienst-Änderung in diesem Update. **Goal erreicht.**
- [x] 2026-12-18 21:18 **Goal erreicht – App-Update-Benachrichtigungen & Steuerung im Benachrichtigungen-Menü (`app/webapp.html`, synchron mit Android `FitnessKindV6`, `WebToolFKWindowsApp`, `WebAppFKWindowsApp`):**
  - [x] **Benachrichtigungen-Menü (`#s-notif`):** Neue Kategorie **System & Updates → App-Updates** (`#notifAppUpdates`, lokal persistiert) inkl. `Europe/Berlin`-Prüfzeitstempel und Button **„Jetzt nach App-Updates suchen“** sowie einheitliche Schalter für Profil, Training & CrownBot. Steuert das automatische Update-Hinweisbanner (`#waUpdateBanner`) direkt. Keine Mail-Dienst-Änderung in diesem Update. **Goal erreicht.**
- [x] 2026-12-18 22:32 **Goal erreicht – API-Key Einrichtungs-Anleitungen mit Direktlinks & Verlängerung (überall):** Einheitliche Schritt-für-Schritt-Anleitungen mit klickbaren Direktlinks (Key-Erstellung + Abrechnung/Verlängerung) an allen API-Key-Eingabestellen eingebaut: Firebase Web API-Key (`app/index.html`, `app/webapp.html`), CrownBot Cloud via API-Keys dynamisch pro Anbieter (`app/webapp.html`), Google Gemini im Webseite-KI-Agent (`app/webseite-agent.js`) und OpenWeatherMap im Wetter-Widget & Cloud-Panel (`app/android-content-editor.js`). Keine Mail-Dienst-Änderung in diesem Update. **Goal erreicht.**
- [x] 2026-12-18 22:45 **Goal erreicht – WebTool-Feinschliff (Fußzeilen-Stand, Favicon & Emoji-Bereinigung):** Fußzeilen-Stand in `app/index.html` & `app/webapp.html` auf `18.12.2026 22:45 Uhr` aktualisiert, `logo_webtool.png` als Favicon verlinkt (kein `favicon.ico` 404 mehr) und restliche dekorative UI-Emojis in `app/script.js`, `app/webseite-agent.js` und `app/android-content-editor.js` sauber entfernt. Keine Mail-Dienst-Änderung. **Goal erreicht.**
