# 🏋️ FitnessKind WebTool FK – Webseite, WebApp & Studiomanager Documentation

Willkommen im Repository von **WebTool FK** (**FitnessKind Webseite, WebApp & Studiomanagement**). Dieses Dokument beschreibt die komplette Architektur, alle drei Anwendungen auf gemeinsamer Code-Basis, den Webseite-Baukasten, den zentralen Inhalt-Editor mit KI-Analyse & 1:1 System-Vorschau sowie die Firebase-Cloud-Anbindung zur Android-App **[FitnessKindV6](https://github.com/erikgoersch0401-design/FitnessKindV6)**.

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
- **Quick-Action-Leiste:** Sofortiger 1-Klick-Zugriff auf **`+ Banner hinzufügen`**, **`✂ Banner skalieren`**, **`📚 Mehrere bearbeiten`**, **`✨ KI-Modus`** und **`🎯 Vorschau-Klick-Tool`**.
- **✂ Banner-Zuschnitt & Skalierer:** Interaktives Skalier-Modal mit Presets für **Android Banner (`16:8`)**, **WebApp Breit (`21:9`)** und **Quadrat (`1:1`)**, Drag-to-Position, Zoom (`100–300 %`) und direktem Bild-/GIF-Upload.
- **📚 Mehrfach-Bearbeitung (Batch-Modus):** Alle Einträge eines Bereichs gleichzeitig auf einem Bildschirm bearbeiten, neue Einträge anhängen, duplizieren und mit einem Klick (**`☁ Alle in Cloud speichern`**) gesammelt veröffentlichen.
- **✨ KI-Modus (Analyse & Auto-Ausfüllen):** Beliebigen Rohtext (Preislisten, Flyer, Kurspläne, Aktionen, Trainingspläne) oder ein Flyer-Bild analysieren – erkennt automatisch Ziel-Kategorie und sämtliche Einzelwerte (auch mehrere Einträge gleichzeitig!) und trägt sie direkt ins Einzelformular oder in den Mehrfach-Modus ein (funktioniert sofort lokal + optional erweitert über Google Gemini).
- **🎯 Vorschau-Klick-Tool:** Markiert steuerbare Bereiche direkt in der 1:1 Vorschau (Android & WebApp) – ein Klick springt unmittelbar in die passende Kategorie bzw. den gewählten Eintrag im Editor.
- **Systemspezifische 1:1 Vorschau (keine App-Emulation!):**
  - **Android (`390 × 844 px`):** 1:1 Abbild der nativen `FitnessKindV6`-Layouts (`activity_profile.xml` Top-Hotbar, `fragment_home.xml` inkl. Check-In, Steckbrief, Studios, `cardTip`-Rotator und `layout_navigation_bar.xml` **Bottom-Navigation unten**).
  - **WebApp (`Desktop 1280 × 800`, `Tablet 768 × 1024`, `Mobil 390 × 844`):** 1:1 echte `webapp.html` im strikten **`readonly=1`-Nur-Ansicht-Modus**, proportional an die Anzeigefläche angepasst.
  - **iOS (`Bald`):** Bereits im System-Umschalter angelegt und ausgegraut.
  - In beiden Modi sind App-Navigation und reguläre App-Buttons gesperrt – **nur die Banner sind sichtbar und lassen sich zum Prüfen öffnen**. Über **`⤢ Vergrößern`** öffnet sich die Großansicht.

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
