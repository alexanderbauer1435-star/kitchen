# KIRA – Kin Intelligence for Routines & Assistance

Sprachassistentin mit Claude für ein Küchen-Tablet an der Wand (getestet für Samsung Galaxy Tab A9+ mit Chrome).
Reine Web-App ohne Server: läuft über GitHub Pages, Schlüssel bleiben nur im Browser des Tablets.

## Funktionen

| | |
|---|---|
| 🎤 Sprechen | Großer Mikrofon-Knopf, Antworten werden vorgelesen |
| 👂 „Hey Kira“ | Aktivierungswort ohne Knopfdruck – über Google oder ⚡ offline am Tablet (Picovoice) |
| 🎙️ Wer spricht? | Erkennt Familienmitglieder an der Stimme (am Gerät, nichts wird hochgeladen); fragt nur nach, wenn es darauf ankommt |
| 📅 Familienkalender | Eigener Google-Kalender „Familienkalender“: Termine per Stimme eintragen und abfragen, auf allen Handys sichtbar |
| 📌 Pinnwand & Push | „Sag den Kindern …“ → Pinnwand am Tablet + Push am Handy (ntfy); Nachrichten vom Handy werden in der Küche angesagt |
| 📱 Handys | KIRA per QR-Code auf die Handys bringen – gleiche Listen, Rezepte, Pinnwand, Gedächtnis; das Tablet ist die Zentrale, die Daten bleiben zu Hause |
| 📢 Durchsage | Vom Handy aus etwas in der Küche laut sagen lassen („Essen ist fertig!“) |
| 🖍️ Malen & Ausmalen | „Mal mir ein Ausmalbild von einem Einhorn“ – KIRA malt selbst; am Tablet antippen und ausmalen oder ausdrucken |
| 🖼️ Bilder | „Zeig mir ein Bild von einem Pinguin“ – echte Fotos aus Wikipedia, groß am Bildschirm |
| 🎵 Lieder | „Spiel das Lied vom Wunschknopf“ – Familien-Liederliste über den offiziellen YouTube-Player |
| 🔗 Rezept-Import | Link (auch „Teilen → KIRA“ am Handy) oder Foto aus dem Kochbuch → vollständig ins Rezeptbuch |
| ✨ Wochenplaner | KI plant die Woche nach Vorlieben, Vorrat und Budget und schreibt die Einkaufsliste |
| 🌤️ Wetter | Wetterkarte direkt in der App (Open-Meteo, ohne Key) |
| ⏲ Timer | Mehrere Küchen-Timer mit Alarmton und Ansage |
| 🛒 Einkaufsliste | Per Sprache befüllen, teilen, QR-Code, Sync mit Todoist-App am Handy |
| 👩‍🍳 Koch-Modus | Rezept Schritt für Schritt, „weiter/zurück“ per Stimme, Mengen skalieren, Timer je Schritt |
| 📷 Kühlschrank-Foto | Foto schicken → Zutaten erkennen → Gerichte vorschlagen |
| 🔎 Websuche | Aktuelle Infos mit Quellen (Claude Web Search) |
| 👨‍👩‍👧 Familie | Jede Person mit eigenem Modell, Anweisungen, Budget; Kinder kindgerecht, Kinder-Sperre mit Eltern-PIN |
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

## Für Kinder & Familie

- **Christkind-Schutz:** KIRA verrät nie, dass es Christkind, Nikolo, Osterhase oder Zahnfee nicht gibt – bei Zweifeln fragt sie liebevoll zurück und verweist an euch. Große Fragen (Tod, Babys, Krieg, Gott) beantwortet sie kurz, ehrlich und liebevoll und schlägt vor, mit Mama oder Papa weiterzureden. Eigene Familienregeln: „Kira, merk dir: …“ (die haben Vorrang).
- **Leiser Elternhinweis** (abschaltbar): Ist ein Kind traurig, hat Angst oder stellt eine große Frage, bekommt ihr eine kurze Benachrichtigung aufs Handy. Protokoll unter ⚙️ → Kinder & Sicherheit.
- **Notfall:** „Ich hab mich geschnitten“, „Es brennt“, „Max hat Tabletten geschluckt“, „Hilfe“ – KIRA zeigt ruhige Anweisungen und die passenden Notrufnummern groß an (Rettung 144, Feuerwehr 122, Polizei 133, Euro-Notruf 112, Vergiftungsinformation 01 406 43 43, Gesundheitsnummer 1450) und alarmiert beide Eltern am Handy mit höchster Priorität. **KIRA telefoniert nie und wählt keinen Notruf** – die Nummern sind reine Anzeige zum Ablesen (abschaltbar unter ⚙️ → Kinder & Sicherheit); benachrichtigt werden nur eure eigenen Handys. „✅ Alles wieder gut“ schickt eine Entwarnung. Bei Erwachsenen entscheidet bei Verletzungen die KI, ob es ein Notfall ist; Feuer und Atemnot lösen immer sofort aus.
- **„Kira, hol Mama“** (oder Papa, oder einen Namen) – Benachrichtigung aufs Handy der Person; funktioniert auch vom Kinderhandy aus, dann meldet sich auch das Küchen-Tablet.
- **Wunschzettel:** „Ich wünsche mir ein rotes Fahrrad“ – landet auf dem Zettel des Kindes. Kinder sehen nur ihre eigenen Wünsche, Eltern sehen alles (mit PIN) und können „besorgt“ abhaken – das erfährt kein Kind.
- **Adventkalender:** Jedes Kind hat seinen eigenen (Türchen gemischt angeordnet). Ein Türchen pro Tag – Fortsetzungsgeschichte mit eigenem Wintertier, Rätsel, Ausmalbild, Bewegungsspiel, Witz, gute Tat, Bastelidee; am 6. der Nikolo, am 24. das große Finale. Verpasste Türchen gehen nachträglich auf, künftige nicht („Noch 3 mal schlafen!“).
- **„Wie oft noch schlafen bis Weihnachten?“** – große Zahl mit Monden. Geht auch für Nikolo, Silvester, Ostern; Geburtstage über die KI (aus dem Gedächtnis).
- **Stopptanz:** „Stopptanz!“ – Lieder aus der Liste, die Musik stoppt zufällig, alle frieren ein.

**Nachrichten aufs Handy:** „Kira, sag Papa, dass das Essen fertig ist“, „Kira, schreib Mama: …“, „Kira, sag allen …“. Die Nachricht landet auf der Pinnwand, erscheint mit vollem Text in KIRA am Handy (verschlüsselt über die Zentrale) und – wenn die ntfy-App den eigenen Kanal abonniert hat – als Benachrichtigung, auch wenn KIRA zu ist. Den Kanal legt die Zentrale automatisch an; am Handy unter ⚙️ → Handys & Pinnwand → **„📲 In der ntfy-App abonnieren“**.

Für Benachrichtigungen braucht es die Tablet-Zentrale oder einen ntfy-Kanal und die Handys mit Person (QR-Code). Test: ⚙️ → Kinder & Sicherheit → „Test: Mama und Papa rufen“.

## Bildschirm bleibt an

⚙️ → **„🔆 Bildschirm am Tablet nie ausschalten“** (Standard: an). KIRA hält den Bildschirm wach, solange sie am Tablet offen ist, und fordert das automatisch neu an, wenn Android es zwischendurch wegnimmt. Klappt das auf einem Gerät nicht, springt eine Ersatz-Methode ein. Der Status steht direkt unter dem Schalter. Optional: **„🌙 Nachts darf der Bildschirm ausgehen“** (Zeiten wie bei „Nachts dunkler“).

Ganz sicher zusätzlich: Android-Einstellungen → **Tablet-Info → Softwareinformationen** → 7× auf **Buildnummer** tippen → **Entwickleroptionen → „Aktiv lassen“**. Dann bleibt der Bildschirm an, solange das Tablet lädt.

## Stimme bleibt dieselbe (v21)

Früher wurden alle Sätze einer Antwort gleichzeitig bei ElevenLabs angefragt. Je nach Plan erlaubt ElevenLabs aber nur 2–3 gleichzeitige Anfragen – bei langen Antworten und Geschichten kam dann „429 too many concurrent requests“, und einzelne Sätze kamen mit der Tablet-Stimme. Jetzt: höchstens 2 Anfragen gleichzeitig (nach einem 429 nur noch 1), wartende Sätze werden zu größeren Stücken zusammengefasst (weniger Anfragen, natürlicher Klang), kurze Störungen werden bis zu dreimal wiederholt, eine Anfrage darf höchstens 15 s dauern. Ist das Guthaben aufgebraucht (oder der Key ungültig), spricht KIRA 30 Minuten lang gleich mit der Tablet-Stimme statt jeden Satz scheitern zu lassen – nach „Speichern“ in den Einstellungen wird die Cloud-Stimme sofort wieder probiert. Bei „Stopp“ werden noch nicht angefragte Sätze verworfen (spart Guthaben). Die letzten Stimmen-Probleme stehen im Hinweis zum 🔊-Verbrauch oben.

## Symbole erklären – für Kinder, die noch nicht lesen (v20)

- **Antippen:** KIRA sagt kurz, was es ist („Ausmalen!“, „Rot“ bei den Farben) und tut es. Läuft gerade eine Geschichte oder hört KIRA zu, bleibt sie still.
- **Lange drücken:** KIRA erklärt nur, ohne etwas zu starten – „Das ist das Buch. Da male ich dir ein Bild und erzähle dir eine Geschichte.“, „Das ist die Kamera …“.
- **„🔊 Was ist was?“** auf der Startseite (oder „Kira, was bedeuten die Bilder?“): KIRA geht alle Kacheln und Knöpfe durch, die gerade erklärte leuchtet gelb.
- Die Video-Pause sagt dazu, wohin man tippen kann („Tipp auf das Buch für eine Geschichte, auf den Stift zum Ausmalen …“).
- Aktiv im Kinderprofil und am Familien-Tablet (wenn Kinder eingetragen sind), nicht im Erwachsenenprofil – ⚙️ → Kinder & Sicherheit → „Symbole erklären“ (Für Kinder / Immer / Aus).

## Videos für Kinder: 1 pro Tag (v19)

Am Tablet gibt es für Kinder **ein Video pro Tag** (⚙️ → Lieder & Bilder → „Videos für Kinder“; alternativ „1 Video pro … Minuten“ oder „keine Grenze“). Kommt ein zweiter Wunsch, zeigt KIRA einen Mond „Morgen gibt es wieder ein Video!“ (bzw. bei der Minuten-Regel eine Uhr mit Countdown), erklärt lieb, warum und schlägt Geschichte, Ausmalen, Quiz oder Adventkalender vor. **„🔓 Eltern: trotzdem abspielen“** übersteuert – mit Eltern-PIN, falls gesetzt, sonst mit einer Rechenaufgabe für Große. „In YouTube öffnen“ (bei Videos, die nur direkt bei YouTube laufen) braucht bei Kindern ebenfalls die Eltern-Bestätigung. Details: Wer innerhalb der ersten 90 Sekunden „was anderes“ sagt, darf tauschen (falsches Lied erwischt). Eine Liste („alle Lieder“) stoppt nach dem ersten Video. Stopptanz zählt als ein Spiel. Erwachsenen-Profil, erkannte Erwachsenenstimme, Handy-Fernbedienung der Eltern und ▶ in den Einstellungen sind ausgenommen.

**YouTube ohne Google-Konto:** Videos laufen im Datenschutz-Modus (youtube-nocookie.com) direkt in KIRA – ohne Anmeldung, nicht im Verlauf oder in den Empfehlungen eines Google-Kontos. Seit v18 liegt eine Schutzfläche über dem Video: Tippen = Pause/Weiter; YouTube-Titel, -Logo und „Auf YouTube ansehen“ sind nicht mehr erreichbar, damit die Kinder nicht in die YouTube-App (mit evtl. angemeldetem Konto) springen. Vollbild über ⛶.

## Adventkalender (v17)

Jedes Kind hat einen eigenen Kalender mit 24 Türchen in gemischter Reihenfolge. Hinter jedem Türchen steckt jetzt eine Überraschung, nicht nur Text: Die zwei Flügel schwingen auf, dann kommen ein **Sammel-Sticker** (⭐ ⛄ 🦌 🍪 … – auf geöffneten Türchen bleibt er im Kalender sichtbar), ein **gemaltes Bild** zum Inhalt (Fortsetzungsgeschichte, Rätsel, Bewegungsspiel, Nikolo …; an Ausmal-Tagen zum Ausmalen), und KIRA liest vor. Der Text ist nur über „📝 Text“ zu sehen. Das heutige Türchen bereitet das Tablet ab 5 Uhr früh im Hintergrund vor, damit es sofort aufgeht. Ältere Türchen, hinter denen nur Text war, bekommen ihr Bild beim nächsten Öffnen nachgemalt. Die Bilder bleiben am Tablet (nicht im Abgleich mit den Handys).

## Geschichten, Gute Nacht, Zähneputzen (v15)

- **Geschichten mit Bild:** „Erzähl mir eine Geschichte von einem kleinen Drachen“ (oder Kachel 📖). KIRA sagt kurz „Ich male dir zuerst ein Bild“, malt ein buntes Bild zur Geschichte, zeigt es groß – und erzählt dann. Der Text steht nicht am Bildschirm (Kinder hören zu); „📝 Text“ zeigt ihn bei Bedarf, dauerhaft unter ⚙️ → Lieder & Bilder. „Wie geht es weiter?“ erzählt ein neues Kapitel mit neuem Bild. Nur eigene Figuren; alte Märchen dürfen nacherzählt werden. Die Bilder landen in „Meine Bilder“.
- **🌙 Gute Nacht:** „Gute Nacht, Kira“ (Kind), „Schlafenszeit“ oder Kachel. Der Bildschirm wird dunkel, KIRA erzählt eine ruhige Geschichte mit den Namen der Kinder, danach spielt eine Spieluhr (Brahms-Wiegenlied, „Morgen kommt der Weihnachtsmann“-Melodie, eigene Sternenklänge) – Dauer einstellbar (Standard 15 Min.). Danach schläft die Eule und der Bildschirm darf ausgehen; morgens endet der Modus von selbst. Sagt ein Erwachsener „Gute Nacht“, wünscht KIRA nur eine gute Nacht.
- **🪥 Zähneputzen:** „Zähne putzen“ oder Kachel. 2 Minuten mit Spieluhr („Alle meine Entchen“), großem Ring und den vier Ecken (oben links → oben rechts → unten links → unten rechts, alle 30 s angesagt). Danach gibt es einen ⭐ – die Sterne zählen je Kind und werden mit den Handys geteilt. „Kira stopp“ oder ⏹ beendet.
- **📤 Bild an Mama/Papa:** „Schick mein Bild an Papa“ – oder 📤 im Ausmal-/Bild-Fenster. Über die Tablet-Zentrale kommt das Bild verschlüsselt in Papas KIRA-App (Galerie). Per ntfy: mit „Push-Inhalte privat halten“ nur der Hinweis, sonst das Bild direkt als Anhang in der ntfy-App (liegt dann bis zu einige Stunden auf dem ntfy-Server).
- **⏰ Erinnerung für jemand anderen:** „Erinnere Papa um 17 Uhr an den Müll“ – klingelt um 17 Uhr am Tablet („Erinnerung für Papa“) und kommt auf Papas Handy (ntfy + KIRA-App). Andere Handys klingeln dafür nicht. „Erinnere mich …“ von einem erkannten Erwachsenen kommt ebenfalls auf dessen Handy.
- **🦉 Mit der Eule spielen:** einmal antippen = sprechen, zweimal = Looping, mehrmals schnell = kitzeln („Hihi!“). Ab und zu taucht etwas zu essen auf (🫐🍓🍪 …): zur Eule ziehen – sie macht den Schnabel auf, mampft und bedankt sich. Nur antippen: die Eule fliegt selbst hin. Nach ein paar Snacks ist sie satt. Abschaltbar: ⚙️ → Ansicht → Futter-Spiel. KIRA weiß, dass sie am Bildschirm eine Eule ist.

## Malen, Bilder & Lieder

- **Malen:** „Mal mir einen Drachen“ (bunt) oder „Mach mir ein Ausmalbild von einer Burg“. Ausmalbilder öffnen sich im Ausmal-Modus: Farbe wählen, Fläche antippen, ↩️ rückgängig, 🖨️ drucken. Alle Bilder liegen unter **🖍️ Ausmalen** auf der Startseite (am Gerät gespeichert, die letzten 24). Bekannte Figuren aus Filmen und Serien (Elsa, Bibi Blocksberg, Paw Patrol …) gehören den Studios – dafür malt KIRA eine eigene Figur zum Thema. Unter ⚙️ → **Lieder & Bilder → Malen mit** lässt sich ein stärkeres Modell für schönere Bilder wählen (kostet mehr).
- **Fotos:** „Zeig mir ein Bild von einem Tiger“ – Fotos aus Wikipedia (freie Lizenzen), groß und zum Durchblättern.
- **Lieder:** „Spiel das Lied vom Wunschknopf“, „Spiel alle Lieder“, „Stopp“, „Weiter“. Gespielt wird über den offiziellen YouTube-Player (youtube-nocookie). Neue Lieder: in der YouTube-App bei einem Video **Teilen → KIRA** (KIRA muss installiert sein), oder ⚙️ → **Lieder & Bilder** → Link einfügen. Jedes Lied kann einen Rufnamen bekommen („Wunschknopf“). Kinder spielen nur Lieder aus der Liste (abschaltbar); Erwachsene können auch andere Lieder verlangen, KIRA sucht dann einen YouTube-Link. Manche Videos erlauben das Abspielen nur direkt bei YouTube – dann zeigt KIRA einen Knopf „In YouTube öffnen“. Während KIRA zuhört oder spricht, pausiert das Video kurz. Solange ein Lied läuft, gehen ohne KI und sofort: **„Kira stopp“ / „Kira aus“**, **„Kira was anderes“** (nächstes bzw. ein anderes Lied aus der Liste), „Pause“ / „weiter“, „lauter“ / „leiser“, „nochmal von vorne“ – dazu große Knöpfe ⏹ Stopp, 🔀 Was anderes und 🎤. Am Android-Tablet hört das Aktivierungswort während der Musik nur mit Picovoice weiter (die Google-Erkennung würde die Musik dauernd unterbrechen) – ohne Picovoice den 🎤-Knopf antippen.
- **Wunschknopf** ist als Serie (Teil 1–3, je Lied + Geschichte) angelegt: „Spiel Wunschknopf“ spielt den nächsten Teil nach dem zuletzt gehörten, „Wunschknopf Teil 2“ / „den dritten Wunschknopf“ einen bestimmten, „von vorne“ Teil 1.
- **Weihnachtslieder:** „Spiel Weihnachtslieder“ spielt alle 🎄-Lieder. Hinzufügen: ⚙️ → Lieder & Bilder → **„🎄 Weihnachtslieder finden“** (bekannte Titel → YouTube-Suche → Video → „Teilen → KIRA“ → **„🎄 Weihnachtslied“**). Jedes Lied lässt sich in der Liste mit 🎄 markieren.
- **Musik in der Küche vom Handy aus steuern:** Am Handy (über die Tablet-Zentrale) „Kira stopp“, „Musik in der Küche aus“, „was anderes“, „lauter“ – oder „Spiel Wunschknopf in der Küche“. Dazu die Kachel „⏹ Küche: Musik aus“.
- **Fotos:** Die Kamera läuft direkt in KIRA (kein Wechsel in die Kamera-App mehr – dabei hat Android Chrome oft beendet: „zu wenig Speicher für vorherige Operation“). 🔄 wechselt zwischen vorderer und hinterer Kamera, 🖼️ nimmt ein Foto aus der Galerie. Beim ersten Mal fragt Chrome, ob KIRA die Kamera benutzen darf.

## Gedächtnis, Stundenplan, Briefe

- **Gedächtnis:** „Kira, merk dir: Max mag keine Pilze“ – „Vergiss das mit den Pilzen“ – „Was weißt du über Lena?“. Einträge stehen unter ⚙️ → 🧠 Gedächtnis (bearbeiten, löschen, 🔒 privat = nur für Erwachsene). Keine Passwörter oder PINs speichern.
- **Stundenplan:** Kachel 🎒 Schule & Briefe → 📷 Stundenplan fotografieren, oder per Sprache („Lena hat dienstags um 8 Turnen, Turnsachen mitnehmen“). Dann: „Was braucht Lena morgen?“. Abends (Standard 19 Uhr) erinnert KIRA ans Taschepacken – am Tablet und als Push am Handy des Kindes.
- **Briefe:** 📷 → „Brief“ – KIRA fasst zusammen, sagt was zu tun ist und trägt Fristen als Erinnerung (Vortag 18 Uhr) und im Familienkalender ein. Alle Briefe stehen unter 🎒 Schule & Briefe.

## Wenn das Mikrofon nicht reagiert

⚙️ → **Zugang → 🔧 Mikrofon testen** zeigt, was am Gerät passiert (Browser, Erlaubnis, Sprache, Protokoll) – ein Screenshot davon hilft bei der Fehlersuche. Häufige Ursachen:

- **Mikrofon gesperrt:** KIRA-Symbol lange drücken → App-Info → Berechtigungen → Mikrofon → „Bei Nutzung der App zulassen“ (im Browser: Symbol links neben der Adresse → Berechtigungen).
- **Samsung Internet statt Chrome:** Die Spracheingabe braucht Google Chrome. KIRA in Chrome öffnen und von dort installieren.
- **App „Google“ deaktiviert:** Chrome nutzt sie für die Spracherkennung (Android-Einstellungen → Apps → Google).
- **Kein Internet:** Die Spracherkennung läuft über Google.

**🦉 Die KIRA-Eule (v14):** schwebt unten neben dem Mikrofon und fliegt ab und zu auf die andere Seite – manchmal in einem großen Bogen über den Bildschirm. Sie zeigt, was KIRA tut: Ohren hoch und Ring beim Zuhören, Blick nach oben mit Gedankenpunkten beim Nachdenken, Schnabel auf und zu beim Sprechen, Lachaugen und Funkeln beim Freuen, Noten bei Musik, auf dem Ast mit „Zzz“ beim Schlafen (Ruhebildschirm, Nachtruhe). Antippen = mit KIRA sprechen. Bei Videos und Kamera verschwindet sie. Abschaltbar unter ⚙️ → Ansicht.

**Nachfragen ohne „Kira“ (v16):** Nach jeder gesprochenen Antwort kann man 8 Sekunden lang einfach weiterreden („und morgen?“) – die Eule spitzt dann die Ohren, unten steht „Du kannst direkt weiterreden“. Hintergrund: Android startet die Google-Erkennung nach jeder Antwort neu, ein sofort gesagtes „Kira“ ging dabei oft verloren. Nachteil: Wer in diesen 8 Sekunden mit jemand anderem redet, spricht mit KIRA – abschaltbar unter ⚙️ → Aktivierungswort. KIRA erkennt außerdem mehr Schreibweisen („Kiera“, „Ki ra“ …). Am zuverlässigsten bleibt das Offline-Aktivierungswort (Picovoice), weil es ohne Neustart-Lücken durchgehend zuhört.

Seit v13 wartet KIRA nach einer Sprechpause ab, ob noch etwas kommt (⚙️ → Aktivierungswort → **Sprechpause abwarten**; automatisch: Kinder 4 s, Erwachsene 1,5–2,5 s). Android beendet die Erkennung schon nach kurzer Stille – KIRA hört dann einfach weiter zu und setzt die Teile zu einem Satz zusammen. Zweimal aufs Mikrofon tippen schickt sofort ab. Hängt die Erkennung fürs Aktivierungswort (Android meldet manchmal kein Ende), startet KIRA sie von selbst neu; ein einmaliges „nicht erlaubt“ von Android führt nicht mehr zu „Blockiert“.

Seit v7 startet der Mikrofon-Knopf immer eine eigene Erkennung und gibt vorher das Mikrofon frei (Aktivierungswort, Picovoice). Auch wenn Android kein „Endergebnis“ liefert, zählt das zuletzt Erkannte. Unterstützt das Gerät „Deutsch (Österreich)“ nicht, wechselt KIRA automatisch auf „Deutsch (Deutschland)“.

## Familie & Stimmerkennung

1. ⚙️ → **Familie, Stimmen & Budget** → Personen anlegen (Name, „Auch genannt“ z. B. *Mama*, Kind ja/nein).
2. Bei jeder Person **🎙️ Stimme anlernen** → 6 kurze Sätze sprechen (aus ca. 1 m Abstand, normale Lautstärke).
3. **🎙️ Testen: Wer spricht?** zeigt, wie sicher die Erkennung ist.

So entscheidet KIRA: Ist die Stimme eindeutig, gilt das Profil der Person (Modell, Budget, Kinder-Regeln). Ist sie unsicher, gilt das gemeinsame Profil „Familie“ – und KIRA fragt nur nach („Wer spricht gerade?“), wenn es wirklich zählt: persönliche Termine, Nachrichten in jemandes Namen, Smart Home, Löschen. „Ich bin Lena“ oder „Hier ist Papa“ funktioniert jederzeit; ein Kind mit Kinderstimme kann sich aber nicht als Erwachsener ausgeben. Antippen des Namens oben korrigiert die Erkennung – KIRA lernt daraus. Die Stimmmerkmale (keine Aufnahmen) bleiben nur auf dem Tablet.

**Wichtig für Android:** Die Stimmerkennung braucht Zugriff auf das Mikrofon-Audio. Mit der Google-Erkennung teilt Android das Mikrofon oft nicht – dann schaltet KIRA den parallelen Abgriff automatisch ab. Zuverlässig funktioniert es mit dem **Offline-Aktivierungswort**, weil dort „Hey Kira“ selbst für die Erkennung genutzt wird.

## Offline-Aktivierungswort (Picovoice, kostenlos für privat)

1. Konto auf **console.picovoice.ai** → *AccessKey* kopieren.
2. *Porcupine* → Wake Word **„Hey Kira“** eingeben, Sprache **German**, *Train* → Plattform **Web (WASM)** → `.ppn`-Datei herunterladen.
3. In KIRA: ⚙️ → **Aktivierungswort** → Erkennung „Offline am Tablet – Picovoice“ → AccessKey eintragen → `.ppn` wählen → Speichern.

In der Kopfzeile steht dann „Kira“ ⚡. Im Koch-Modus nutzt KIRA weiter die Google-Erkennung, damit „weiter“ und „zurück“ ohne Aktivierungswort gehen. Bei einem Fehler (z. B. falscher Key) fällt KIRA automatisch auf Google zurück.

## Google-Familienkalender

Benötigt den eigenen Server (unten). KIRA bekommt nur Zugriff auf Kalender, die sie selbst anlegt (Berechtigung `calendar.app.created`) – deine übrigen Kalender bleiben unsichtbar.

1. **console.cloud.google.com** → neues Projekt „KIRA“ → *APIs & Dienste → Bibliothek* → **Google Calendar API** aktivieren.
2. *OAuth-Zustimmungsbildschirm*: Typ **Extern**, App-Name „KIRA“, deine E-Mail; Bereich `…/auth/calendar.app.created` hinzufügen; dich selbst als Testnutzer eintragen. Danach **„App veröffentlichen“ (In Produktion)** – sonst läuft die Anmeldung nach 7 Tagen ab. Die Warnung „Google hat diese App nicht überprüft“ beim Verbinden mit *Erweitert → Weiter zu KIRA* bestätigen (das ist deine eigene App).
3. *Anmeldedaten → OAuth-Client-ID* → **Webanwendung** → autorisierte Weiterleitungs-URI: `https://kira.<dein-name>.workers.dev/google/callback`.
4. Im Cloudflare-Worker die Secrets `GOOGLE_CLIENT_ID` und `GOOGLE_CLIENT_SECRET` setzen (optional Variable `TIMEZONE`, Standard `Europe/Vienna`) und den neuen `server/worker.js`-Code deployen.
5. In KIRA: ⚙️ → **Google-Familienkalender** → Name (z. B. „Familienkalender“ oder zum Testen „familycalendar“) → **Mit Google verbinden** → Google-Anmeldung → zurück in KIRA wird der Kalender automatisch angelegt.
6. **👥 Mit Familie teilen** (E-Mail-Adressen) → die anderen sehen den Kalender in ihrer Google-Kalender-App.

Beispiele: „Was steht morgen an?“ (gratis, ohne KI), „Trag Freitag um 15 Uhr Zahnarzt für Lena ein“, „Haben wir am Wochenende schon was vor?“.

## Tablet-Zentrale (empfohlen)

Das Küchen-Tablet ist die Zentrale: Dort liegen alle gemeinsamen Daten und der Anthropic-Key. Die Handys verbinden sich über den Nachrichtendienst **ntfy** – jede Nachricht ist mit einem Familienschlüssel (AES-256-GCM) verschlüsselt, den nur eure Geräte kennen. ntfy sieht nur unlesbare Zeichen und löscht sie nach spätestens 12 Stunden. Kein eigener Server, kein Konto.

1. Am Tablet: ⚙️ → **Handys & Pinnwand** → **„📡 Tablet ist die Zentrale“** einschalten → Speichern.
2. **📱 QR-Code für ein Handy** → am Handy mit der Kamera scannen → in Chrome öffnen → Person wählen → im Chrome-Menü **„Zum Startbildschirm hinzufügen“**.
   Fehlen Papa, Mama, Oma oder Opa am Tablet, erscheinen sie trotzdem als Knöpfe (👨 Papa, 👩 Mama, 👵 Oma, 👴 Opa) – antippen genügt; für andere Namen „👤 Jemand anderes …“. Das Tablet nimmt die Person automatisch in die Familie auf (gibt es den Namen schon, wird das Handy dieser Person zugeordnet). Dasselbe geht später unter ⚙️ → „Handy von“ und am Tablet unter Familie mit „＋ Papa“, „＋ Mama“ …
3. Fertig: Einkaufsliste, Wochenplan, Rezepte, Erinnerungen, Vorrat, Pinnwand, Gedächtnis, Stundenplan und Briefe sind auf allen Geräten gleich. Fragen am Handy beantwortet das Tablet – im Profil der Person, mit ihrem Budget (Kinder bleiben Kinder). Timer, Radio und Koch-Modus laufen direkt am Handy.

**Gut zu wissen:**
- KIRA muss am Tablet **offen** und im WLAN sein. Ist das Tablet aus, sagt das Handy „Das Tablet antwortet gerade nicht“. Änderungen am Handy werden gemerkt und nachgereicht.
- Fotos (Kühlschrank, Briefe) gehen über die Zentrale nicht – dafür am Tablet fotografieren.
- ntfy.sh ist gratis mit Tageskontingent. Der Status in den Einstellungen zeigt, wie viele Nachrichten heute verschickt wurden. Reicht es nicht: ntfy-Supporter-Abo oder ein eigener ntfy-Server (Feld „ntfy-Server“).
- Handy verloren? Am Tablet **„Neuen Familienschlüssel“** → alle anderen Handys scannen den QR-Code neu.
- Google-Kalender eintragen geht weiterhin nur mit dem eigenen Server (unten).

## Handys verbinden

Es gibt drei Wege, die sich ergänzen:

| Weg | Was am Handy ankommt | Einrichtung |
|---|---|---|
| **Push (ntfy)** | „Sag den Kindern …“ als Benachrichtigung; vom Handy aus Nachrichten an die Küche schicken | App **ntfy** (Android/iOS, gratis) → Familien-Kanal abonnieren (+ eigener Kanal `…-name`) |
| **KIRA am Handy** | Gleiche Einkaufsliste, Rezepte, Wochenplan, Vorrat, Pinnwand, Gedächtnis; KIRA fragen ohne eigenen Key | Tablet-Zentrale (oben) oder eigener Server → **📱 QR-Code** am Handy scannen → Person wählen → „Zum Startbildschirm“ |
| **Google-Kalender** | Familienkalender in der normalen Kalender-App | „Mit Familie teilen“ (siehe oben) |

**Was abgeglichen wird** (über die Tablet-Zentrale sofort, über den eigenen Server etwa jede Minute): Einkaufsliste, Wochenplan, Rezepte, Erinnerungen, Vorrat, Pinnwand, Gedächtnis, Stundenplan, Briefe. **Was am Gerät bleibt:** API-Keys, Stimmproben, Einstellungen. Ändern zwei Geräte gleichzeitig dieselbe Liste, führt KIRA die Änderungen zusammen (Hinzugefügtes bleibt, Gelöschtes bleibt gelöscht).

Der QR-Code enthält den Familienschlüssel (bzw. Server-Adresse und Token) und den Push-Kanal, nicht den Anthropic-Key – nur Familienmitgliedern zeigen. Der Push-Kanal ist wie ein Passwort: lang und zufällig lassen (Knopf „🎲 Kanal erzeugen“). Mit **„🔒 Benachrichtigungen ohne Inhalt“** (Standard) steht in der Push-Nachricht nur „Neue Nachricht – in KIRA ansehen“; der Text selbst geht nur verschlüsselt über die Zentrale.

**ntfy-App:** Android im Google Play Store oder bei F-Droid, iPhone im App Store – jeweils „ntfy“ von Philipp C. Heckel. Infos unter ntfy.sh. Am Handy installiert, erscheint KIRA auch im **Teilen-Menü** – so landet ein Rezept-Link mit zwei Tipps im Rezeptbuch.

## Eigener Server (optional, Cloudflare Worker, kostenlos)

Alternative zur Tablet-Zentrale, falls die Handys auch ohne laufendes Tablet funktionieren sollen oder Google-Kalender-Einträge gewünscht sind. Damit liegt der Anthropic-Key nicht mehr am Tablet, und Einkaufsliste, Wochenplan, Rezepte, Erinnerungen und Vorrat werden zwischen Tablet, Handys usw. abgeglichen.

1. Kostenloses Konto auf cloudflare.com → **Workers & Pages → Create → Worker** (Name z. B. `kira`) → **Edit code** → Inhalt von `server/worker.js` einfügen → **Deploy**.
2. **Storage & Databases → KV → Create namespace** (Name `kira-sync`). Im Worker unter **Settings → Bindings → KV namespace**: Variable `KIRA` → diesen Namespace.
3. Im Worker unter **Settings → Variables and Secrets**:
   - Secret `ANTHROPIC_API_KEY` = dein Anthropic-Key
   - Secret `KIRA_TOKEN` = ein langes Zufallspasswort (z. B. 32 Zeichen)
   - Text `ALLOWED_ORIGIN` = `https://alexanderbauer1435-star.github.io`
   - optional `MAX_TOKENS` (z. B. `2048`) und `ALLOWED_MODELS` (z. B. `claude-haiku-5-5,claude-sonnet-5-5`)
4. In KIRA: ⚙️ → **Sicherung & eigener Server** → Adresse `https://kira.<dein-name>.workers.dev` und Token eintragen → **Server testen** → Schalter setzen → Speichern. Den API-Key im Feld „Anthropic API-Key“ kannst du dann leeren.
5. Weitere Geräte (z. B. Handys): am Tablet ⚙️ → **Handys & Pinnwand** → **📱 QR-Code** – oder Adresse + Token von Hand eintragen.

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
js/story.js           Geschichten mit Bild, Gute Nacht, Spieluhr, Zähneputzen, Bild an die Eltern
js/owl.js             die KIRA-Eule (Zustände, Flüge, Antippen, Futter-Spiel)
js/voiceid.js         Stimmerkennung (MFCC + Stimmhöhe, nur lokal), Wer spricht?
js/wakepv.js          Offline-Aktivierungswort (Picovoice Porcupine)
js/calendar.js        Google-Familienkalender (über den Server)
js/family.js          Pinnwand, Push (ntfy), Handy-Einrichtung, Rückfrage-Regeln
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
server/worker.js      Cloudflare Worker: Claude-Weiterleitung, Sync, Google-Kalender (OAuth)
js/shopping.js        Einkaufsliste + Todoist
js/dashboard.js       Ruhemodus, Fotos (IndexedDB)
js/claude.js          Claude-API, Werkzeuge, Gesprächsablauf
js/settings.js        Einstellungen, Profile-Editor
js/main.js            Start
sw.js, manifest       Installierbar als App
vendor/qrcode.js      QR-Code-Generator (MIT, Kazuhiko Arase)
vendor/picovoice/     Porcupine Web 4.0.1 + WebVoiceProcessor 4.0.10 + deutsches Modell (Apache-2.0)
```

Modellpreise stehen in `js/store.js` (`MODELS`) und lassen sich dort anpassen.
