# KIRA – Kitchen Intelligence for Recipes & Assistance

Sprachassistentin mit Claude für ein Küchen-Tablet an der Wand (getestet für Samsung Galaxy Tab A9+ mit Chrome).
Reine Web-App ohne Server: läuft über GitHub Pages, Schlüssel bleiben nur im Browser des Tablets.

## Funktionen

| | |
|---|---|
| 🎤 Sprechen | Großer Mikrofon-Knopf, Antworten werden vorgelesen |
| 👂 „Hey Kira“ | Aktivierungswort ohne Knopfdruck (experimentell) |
| 🌤️ Wetter | Wetterkarte direkt in der App (Open-Meteo, ohne Key) |
| ⏲ Timer | Mehrere Küchen-Timer mit Alarmton und Ansage |
| 🛒 Einkaufsliste | Per Sprache befüllen, teilen, QR-Code, Sync mit Todoist-App am Handy |
| 👩‍🍳 Koch-Modus | Rezept Schritt für Schritt, „weiter/zurück“ per Stimme, Mengen skalieren, Timer je Schritt |
| 📷 Kühlschrank-Foto | Foto schicken → Zutaten erkennen → Gerichte vorschlagen |
| 🔎 Websuche | Aktuelle Infos mit Quellen (Claude Web Search) |
| 👨‍👩‍👧 Profile | z. B. Familie und Kinder – eigenes Modell, eigene Anweisungen, eigenes Budget, Eltern-PIN |
| 💰 Budget | Monatslimit, Warnung ab 80 %, danach Haiku 5.5 oder Stopp |
| 🔊 Cloud-Stimme | Optional OpenAI oder ElevenLabs statt Tablet-Stimme |
| 💡 Smart Home | Home Assistant: Licht, Steckdosen, Heizung, Rollos, Szenen |
| 🖼️ Ruhemodus | Große Uhr, Wetter, Timer, Einkaufsliste, Google-Kalender, Familienfotos, Nachtdimmung |
| 📊 Verbrauch | Tokens und Kosten je Antwort, Sitzung, Monat, Profil |
| 🔍 Großanzeige | Nur die letzte Antwort groß – vom Herd aus lesbar; „📜 Verlauf“ zeigt alles |
| 🖥️ Querformat | Seitenleiste mit Uhr, Wetter, Timern, Erinnerungen, Wochenplan, Einkaufsliste |
| ⚡ Schnellbefehle | Timer, Einkaufsliste, Wetter, Uhrzeit, Lieblingsrezept öffnen – ohne KI, sofort, $0 |
| 🗣️ Sofort sprechen | Antworten werden gestreamt und Satz für Satz vorgelesen |
| ♻ Prompt Caching | Grundanweisungen und Verlauf werden zwischengespeichert – deutlich günstiger |
| 📖 Rezeptbuch | Lieblingsrezepte mit ⭐ speichern, per Stimme öffnen |
| 🗓 Wochenplan | Essen planen, Zutaten der Woche mit einem Tipp auf die Einkaufsliste |
| 🔔 Erinnerungen | „Erinnere mich um 17 Uhr an …“ mit Alarm und Ansage |
| 🧒 Kinder-Extras | Hausaufgabenhilfe (auch per Foto), Quiz, Gute-Nacht-Geschichte |
| 📷 Bewegungsmelder | Frontkamera weckt das Dashboard aus dem Schlafmodus (nur lokal ausgewertet) |
| 🏠 Startseite | Große Kacheln für Wetter, Timer, Einkauf, Kochen, Wochenplan, Vorrat, Radio, Erinnerungen, Tagesüberblick |
| ✨ Erster Start | Geführte Einrichtung in 3 Schritten (Key, Ort, Mikrofon & Stimme) |
| 📻 Radio | Ö3, FM4, Ö1, Radio Wien/NÖ/Kärnten, Kronehit, Arabella oder jede Musikrichtung – wird leiser, wenn KIRA spricht |
| ☀️ Morgen-Briefing | Zur eingestellten Zeit (optional erst bei Bewegung): Wetter, Erinnerungen, Essen, Ablaufendes, Einkauf – gratis; optional Nachrichten und Radio |
| 🥫 Vorrat | Kühlschrank/Tiefkühler/Vorrat mit Ablaufdatum, Einkauf per Foto erfassen, „Was muss weg?“, Grundvorrat → Einkaufsliste |
| 🔊 Stimmen-Zähler | ElevenLabs-Credits live, Sprach-Cache spart Credits bei wiederkehrenden Sätzen |
| 💾 Sicherung | Alles als Datei sichern und wiederherstellen |
| 🖧 Eigener Server | Optional: Anthropic-Key nur am Server, Listen-Sync zwischen Geräten |

## Einrichtung

1. **GitHub Pages aktivieren:** Repository → *Settings → Pages* → Source „Deploy from a branch“, Branch `main`, Ordner `/ (root)` → *Save*.
   - Mit kostenlosem GitHub-Konto funktioniert Pages nur bei **öffentlichen** Repositorys. Das ist unbedenklich: In den Dateien stehen keine Schlüssel.
   - Mit GitHub Pro geht es auch privat.
2. Nach ca. 1 Minute ist KIRA unter `https://alexanderbauer1435-star.github.io/kitchen/` erreichbar.
3. Am Tablet in **Chrome** öffnen → Anthropic-API-Key eintragen → *Verbindung testen* → *Speichern*.
4. Chrome-Menü ⋮ → **„Zum Startbildschirm hinzufügen“ / „App installieren“** → startet im Vollbild wie eine App.
5. Mikrofon-Zugriff erlauben, wenn Chrome fragt.

**Tipps für die Wandmontage:** Tablet dauerhaft am Strom; in Android unter *Einstellungen → Anzeige* das Bildschirm-Timeout hoch stellen (KIRA hält den Bildschirm zusätzlich wach); für echten Kiosk-Betrieb Android „App anheften“ nutzen.

## Optionale Dienste

- **Websuche:** einmalig in der Claude Console unter *Settings → Privacy* aktivieren. Kosten: $10 je 1.000 Suchen plus Tokens.
- **Todoist (Einkaufsliste am Handy):** Token aus Todoist → *Einstellungen → Integrationen → Entwickler*. KIRA legt das Projekt „Einkauf“ an; Änderungen am Handy erscheinen spätestens nach 3 Minuten am Tablet.
- **Home Assistant:** https-Adresse (z. B. Nabu Casa) + langlebiges Zugriffstoken. In Home Assistant bei *HTTP → CORS allowed origins* `https://alexanderbauer1435-star.github.io` eintragen. Schlösser, Alarmanlagen und Garagentore/Tore sind gesperrt.
- **Cloud-Stimme:** OpenAI-Key (Modell `gpt-4o-mini-tts`) oder ElevenLabs-Key + Voice-ID. Kosten fallen beim Anbieter an und sind nicht in der Verbrauchsanzeige enthalten.
  - ElevenLabs: Konto auf elevenlabs.io → Profil/Einstellungen → *API Keys* → Key erstellen (Berechtigung Text to Speech). Stimme unter *Voices* wählen → Voice-ID kopieren. Der Gratis-Plan enthält 10.000 Credits pro Monat (privat nutzbar, ca. 1 Credit je Zeichen), Starter ab etwa $5–6/Monat für 30.000.
- **Kalender im Ruhemodus:** Google Kalender → Einstellungen → Kalender → „Kalender integrieren“ → Einbettungs-Link.

## Eigener Server (optional, Cloudflare Worker, kostenlos)

Damit liegt der Anthropic-Key nicht mehr am Tablet, und Einkaufsliste, Wochenplan, Rezepte, Erinnerungen und Vorrat werden zwischen Tablet, Handys usw. abgeglichen.

1. Kostenloses Konto auf cloudflare.com → **Workers & Pages → Create → Worker** (Name z. B. `kira`) → **Edit code** → Inhalt von `server/worker.js` einfügen → **Deploy**.
2. **Storage & Databases → KV → Create namespace** (Name `kira-sync`). Im Worker unter **Settings → Bindings → KV namespace**: Variable `KIRA` → diesen Namespace.
3. Im Worker unter **Settings → Variables and Secrets**:
   - Secret `ANTHROPIC_API_KEY` = dein Anthropic-Key
   - Secret `KIRA_TOKEN` = ein langes Zufallspasswort (z. B. 32 Zeichen)
   - Text `ALLOWED_ORIGIN` = `https://alexanderbauer1435-star.github.io`
   - optional `MAX_TOKENS` (z. B. `2048`) und `ALLOWED_MODELS` (z. B. `claude-haiku-5-5,claude-sonnet-5-5`)
4. In KIRA: ⚙️ → **Sicherung & eigener Server** → Adresse `https://kira.<dein-name>.workers.dev` und Token eintragen → **Server testen** → Schalter setzen → Speichern. Den API-Key im Feld „Anthropic API-Key“ kannst du dann leeren.
5. Auf weiteren Geräten (z. B. Handy) KIRA öffnen und dieselbe Server-Adresse + Token eintragen.

## Sicherheit

- API-Keys liegen nur im `localStorage` dieses Browsers und gehen direkt an den jeweiligen Anbieter.
- Alle Seiten unter `alexanderbauer1435-star.github.io` teilen sich denselben Browser-Speicher. Auf dem Küchen-Tablet daher keine fremden Seiten dieser Domain öffnen.
- Für den Anthropic-Key am besten in der Console ein **Ausgabenlimit** setzen und einen eigenen Key nur fürs Tablet verwenden.

## Aufbau

```
index.html            Oberfläche
css/kira.css          Gestaltung
js/store.js           Einstellungen, Profile, Preise, Verbrauch, Budget
js/ui.js              Chat, Dialoge, PIN, QR-Code
js/voice.js           Spracherkennung, Aktivierungswort, Sprachausgabe, Töne
js/tools.js           Wetter, Timer, Links, Home Assistant
js/recipe.js          Koch-Modus
js/planner.js         Rezeptbuch, Wochenplan, Erinnerungen
js/commands.js        Schnellbefehle ohne KI
js/motion.js          Bewegungsmelder (Kamera, nur lokal)
js/quick.js           Schnellwahl-Leiste, Kinder-Modi, Ansicht
js/home.js            Startseite (Kacheln), Willkommen beim ersten Start
js/radio.js           Radio mit automatischem Leiserdrehen
js/briefing.js        Morgen-Briefing
js/pantry.js          Vorrat mit Ablaufdaten
js/backup.js          Sicherung, Sync über eigenen Server
server/worker.js      Cloudflare Worker: Claude-Weiterleitung + Sync
js/shopping.js        Einkaufsliste + Todoist
js/dashboard.js       Ruhemodus, Fotos (IndexedDB)
js/claude.js          Claude-API, Werkzeuge, Gesprächsablauf
js/settings.js        Einstellungen, Profile-Editor
js/main.js            Start
sw.js, manifest       Installierbar als App
vendor/qrcode.js      QR-Code-Generator (MIT, Kazuhiko Arase)
```

Modellpreise stehen in `js/store.js` (`MODELS`) und lassen sich dort anpassen.
