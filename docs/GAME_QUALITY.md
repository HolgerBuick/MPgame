# Was ein Spiel wirklich gut macht – und was das für „Die Insel“ heißt

Eine Arbeitsliste. Jeder Punkt hat drei Teile: **Worum es geht** (die Regel, die für fast jedes gute Spiel gilt),
**Stand** (wie „Die Insel“ heute dasteht, ehrlich) und **Aufgaben** (konkret, mit der Stelle im Code).
Ganz unten steht eine Reihenfolge für die Umsetzung in Runden. Erledigtes wird abgehakt (`[x]`), Neues ergänzt.

Leitfrage für alles: *Will ein Spieler nach 5 Minuten weiterspielen, und kommt er morgen wieder – weil es ihm Freude
macht, nicht weil er sich gedrängt fühlt?*

---

## 1. Eine Kernschleife, die sich gut anfühlt

**Worum es geht:** Das, was man immer wieder tut (bei uns: sammeln → pflanzen → ernten → verkaufen → bauen), muss
schon für sich Spaß machen – auch ohne Belohnungen drumherum. Jede Runde der Schleife sollte etwas Neues freischalten
oder sichtbar verändern.

**Stand:** Die Schleife steht und ist durch Ziele, Stufen und Aufträge gut gefüllt. Schwach: Die Wege zwischen Feld,
Lager und Markt werden mit der Zeit lang, und es gibt wenig *Entscheidungen* in der Schleife (was lohnt sich mehr?).

**Aufgaben:**
- [x] Ernten bringt manchmal eine „Prachtfrucht“ (goldener Kürbis …) mit mehr Wert – kleine Überraschung in der
      häufigsten Handlung (`shared/src/farming.ts`, Server `act` in `world.ts`).
      *Erledigt:* 4 % der Ernten bringen 2 Früchte mehr, mit Sternen aus dem Feld (`PRIZE_CHANCE` in `seasons.ts`).
- [x] Marktpreise schwanken leicht pro Tag (gleich für alle, aus dem Datum berechnet wie das Wetter) und der Markt
      zeigt „heute gefragt: 🥕 +30 %“ – gibt eine echte Entscheidung, was man anbaut (`shared/src/market.ts`).
      *Erledigt:* zwei Waren pro Tag bringen +50 % (`wantedItems`, `sellPrice` in `shared/src/daily.ts`).
- [x] Gießen oder Dünger als optionale Beschleunigung (Regen gießt von allein) – macht Wetter bedeutsam.
      *Erledigt:* 🪣 Gießkanne (Markt/Werkstatt): ein wachsendes Beet antippen → ein Viertel schneller reif, einmal
      pro Pflanze; Regen gießt alle Beete von selbst (`watered`, `thirsty` in `farming.ts`, `rainWaters` im Server).

## 2. Sofortiges, saftiges Feedback („Game Feel“)

**Worum es geht:** Jede Berührung braucht eine Antwort in unter 100 ms: Bewegung, Klang, Teilchen, Zahl. Kleine
Übertreibungen (Wackeln, Aufploppen, Nachfedern) machen einfache Handlungen befriedigend.

**Stand:** Schon viel da: fliegende Beute, hochzählende Zahlen, Combos, Glitzern, über 40 Klänge.
Lücken: Fällen und Abbauen haben keinen Treffer-Moment (der Baum wackelt nicht, fällt nicht), Tippen auf eine Kachel
hat keinen eigenen Klick, das Handy vibriert nie.

**Aufgaben:**
- [x] Baum wackelt bei jedem Axtschlag und kippt beim Fällen um; Stein bröckelt mit Splittern (`client/src/game.ts`).
      *Erledigt:* Der Baum kippt beim Fällen um (Blätter, Wackler der Kamera), Steine zerbröseln (`tileFx`).
- [x] Kurze Vibration (`navigator.vibrate(15)`) bei Ernte, Kauf, Stufe – abschaltbar zusammen mit dem Ton.
      *Erledigt:* `BUZZ` in `client/src/sfx.ts`.
- [x] Leiser Tipp-Klick und ein kleiner Ring an der getippten Stelle, damit jede Eingabe bestätigt ist.
- [x] Fußspuren/Staub beim Laufen, Wasserspritzer am Ufer.
      *Erledigt (Staub):* bei jedem Schritt ein kleines Wölkchen, hinter dem Traktor mehr (`dust` in `game.ts`).

## 3. Klare Ziele auf drei Zeitskalen

**Worum es geht:** Immer ein Ziel für *jetzt* (die nächste Minute), für *heute* (diese Sitzung) und für *später*
(Wochen). Der Spieler sollte nie fragen „was soll ich jetzt tun?“.

**Stand:** Jetzt: Aktionsleiste und „✨ Fertig“. Heute: Ziel-Banner (23 Ziele), Aufträge. Später: Stufen, Flugzeug.
Lücke: Nach dem letzten Ziel ist Schluss; es gibt keine Tagesaufgaben und kein großes Langzeitprojekt.

**Aufgaben:**
- [x] **Tagesaufgaben:** drei kleine Aufgaben pro Tag („Ernte 10 Weizen“, „Fange 2 Fische“, „Koche 1 Brot“), aus
      dem Datum gewürfelt, mit Belohnung; ersetzt nicht das Tagesgeschenk (`shared/src/progress.ts`,
      `server/src/features/rewards.ts`, Karte in `client/src/ui/rewards.ts`).
      *Erledigt:* nach Stufe ausgewählt, automatisch belohnt, Bonus für alle drei (`TASKS`, `server/src/features/daily.ts`).
- [x] Ziele nach dem letzten Ziel endlos weiter („Ernte 500 …“) mit steigenden Zahlen.
      *Erledigt:* `endlessGoal`.
- [x] Ein großes Langzeitprojekt pro Welt, z. B. ein **Leuchtturm**, zu dem alle Spieler Material beitragen; er wird
      in Stufen sichtbar höher gebaut (siehe 8. Gemeinsam spielen).
- [x] Ziele für *Wochen*: **Abzeichen** in drei Stufen (Bronze, Silber, Gold) für Dinge, die man oft tut.
      *Erledigt:* `BADGES` in `shared/src/badges.ts`, `payBadges` in `server/src/features/rewards.ts`, Raster im ☰-Menü.

## 4. Die ersten 5 Minuten (Einstieg)

**Worum es geht:** Neue Spieler entscheiden in Minuten, ob sie bleiben. Zeigen statt erklären, ein Schritt nach dem
anderen, früh ein Erfolgserlebnis, nichts Wichtiges hinter Text verstecken.

**Stand:** Die ersten Ziele führen grob, die Hilfe steht im Menü. Aber ein neuer Spieler sieht sofort viele Knöpfe und
Karten (Tagesgeschenk über allem), und nichts zeigt mit dem Finger, *wohin* er tippen soll.

**Aufgaben:**
- [x] Geführter Start für neue Spieler: ein hüpfender Pfeil über dem nächsten Ziel in der Welt („tippe den Baum“), bis
      die ersten 3–4 Ziele geschafft sind (Ziel → Kachelart → nächste passende Kachel suchen, im Client).
      *Erledigt:* 👇 über dem Ziel für die ersten 6 Ziele (`hintTarget` in `game.ts`).
- [x] Am ersten Tag kein Tagesgeschenk-Popup vor dem ersten Ziel; erst danach (Reihenfolge in `ui/rewards.ts`).
- [x] Knöpfe erst einblenden, wenn sie gebraucht werden (Fahrzeugknopf erst mit Fahrzeug, Lager erst mit Lager).
      *Erledigt:* der Lager-Knopf erscheint mit dem ersten eigenen Lagerhaus (der Fahrzeugknopf war schon so).
- [x] Die erste Ernte reift schneller (z. B. 30 s), damit die Schleife einmal ganz erlebt wird.
      *Erledigt:* `FIRST_CROP_MS` / `plantedAt` in `shared/src/farming.ts`.

## 5. Übersicht und Lesbarkeit

**Worum es geht:** Auf einen Blick erkennen: Was gehört mir? Was ist fertig? Was kann ich hier tun? Was fehlt mir?
Gleiche Dinge sehen immer gleich aus.

**Stand:** Gut: ausgegraute Aktionen sagen, was fehlt; Abzeichen an Tieren; Fortschrittsbalken an Feldern.
Lücken: Eigenes und Fremdes ist schwer zu unterscheiden; auf der Karte sieht man nicht, wo etwas fertig ist.

**Aufgaben:**
- [x] Eigene Felder/Bauten mit einem dezenten Rahmen in der Spielerfarbe (Farbe kommt schon aus der Spieler-ID).
      *Erledigt:* ein feiner Rand in der Hemdfarbe des Erbauers um jede Gruppe seiner Bauten – nur wenn mehr als einer
      auf der Insel gebaut hat (`drawOwners` in `game.ts`); Felder selbst gehören niemandem.
- [x] Minikarte zeigt reife Felder, hungrige Tiere und offene Aufträge als Punkte (`client/src/minimap.ts`).
      *Erledigt:* gelbe Punkte für reife Felder, rote/grüne Ringe um hungrige/fertige Tiere, mit Legende.
      (Aufträge gibt es nur am Markt, der schon ein Symbol hat.)
- [x] Ein „Was ist das?“-Langdruck auf jede Kachel/Sache mit kurzem Text.
      *Erledigt:* Finger halten (550 ms) → Name, wofür es gut ist, was darauf wächst und wem es gehört (`infoAt`,
      `TILE_INFO` in `i18n.ts`); die Welt merkt sich die Namen ihrer Mitglieder (`names` im Spielstand).

## 6. Belohnungsrhythmus – ohne Druck

**Worum es geht:** Mischung aus festen (Stufe, Ziel), variablen (Glücksfund, Fang) und seltenen großen Belohnungen.
Aber: keine Verlustangst als Hebel (keine verfallenden Serien mit Strafe, keine Countdowns, die Druck machen).

**Stand:** Viele Belohnungen schon da (Tagesgeschenk mit 7-Tage-Serie, Glücksfunde, Stufen- und Zielprämien).
Die Serie fällt nach einem verpassten Tag auf 1 zurück – das kann frustrieren.

**Aufgaben:**
- [x] Serie milder: ein verpasster Tag lässt die Serie nur einen Schritt zurückgehen statt auf 1 („Gnadentag“).
      *Erledigt:* `nextStreak` in `shared/src/progress.ts`.
- [x] **Sammelalbum:** jede Fischart, Pflanze, Tier, Gericht wird beim ersten Mal ins Album eingetragen; volle Seiten
      geben Belohnungen. Billig zu bauen, lange motivierend (Stats-Schlüssel `seen:<id>`).
      *Erledigt:* 5 Seiten im ☰-Menü (`ALBUM`, `albumSeen`).
- [x] Seltene Fänge/Funde mit eigener Fanfare und einem Eintrag im Welt-Ticker („Anna hat einen Goldfisch gefangen!“).
      *Erledigt:* Tropenfisch und Goldfund stehen im Ticker (die Fanfare gab es schon beim Glücksfund).

## 7. Abwechslung und Überraschung

**Worum es geht:** Das Gleiche in leicht anderer Form hält frisch: Tageszeit, Wetter, Ereignisse, seltene Besucher,
Jahreszeiten. Das Spiel sollte sich jede Woche ein bisschen anders anfühlen.

**Stand:** Tag/Nacht und Regen gibt es; sonst ist jeder Tag gleich.

**Aufgaben:**
- [x] **Kleine Ereignisse** aus dem Datum berechnet (für alle gleich): ein wandernder Händler mit seltener Ware, ein
      Schwarm Fische am Ufer, ein Regenbogen nach Regen mit Bonus-Ernte.
      *Erledigt (Teil):* Erntefest, Fischschwarm, Glücksstunde je eine Stunde (`eventAt`). Offen: wandernder Händler.
- [x] **Jahreszeiten** (eine pro Woche): andere Farben, eine Saison-Pflanze, Schnee im Winter.
      *Erledigt:* `shared/src/seasons.ts`; Farben in `tiles.ts`, Schnee und Herbstlaub in `ambient.ts`.
- [x] Nachts Glühwürmchen und ein seltener Nachtfisch – ein Grund, auch abends zu spielen.
- [x] **Entdecken:** Die Insel selbst hatte keine Geheimnisse – alles war planbar. *Erledigt (Runde 19):* Strandgut
      wird angespült (`shared/src/beach.ts`, `server/src/features/beach.ts`), manchmal eine Flaschenpost mit Schatzkarte:
      ein ✖ irgendwo auf der Insel, dort gräbt man eine Truhe aus.
- [x] Besuchsboot am Markt: jeden Tag ein gemeinsamer Wunsch (doppelt bezahlt, Geschenk für alle Helfenden) und
  zwei seltene Dekostücke. Es bleibt bewusst den ganzen Tag, statt nach einer Stunde zu verschwinden (kein Druck).

## 8. Gemeinsam spielen

**Worum es geht:** Mehrspieler glänzt, wenn man sich *gegenseitig braucht oder beschenkt*, nicht nur nebeneinander
steht. Kooperation vor Konkurrenz in einem gemütlichen Spiel; Ärgern (Rammen, Raketen) nur in Maßen.

**Stand:** Gemeinsame Welt, Emotes, Aufträge (wer zuerst liefert); seit Runde 4 auch Geschenke, ein Welt-Ticker und
der gemeinsame Leuchtturm.

**Aufgaben:**
- [x] **Geschenke:** Dinge einem anderen Spieler schenken (antippen → „Schenken“), mit Herzchen-Animation.
      *Erledigt:* andere Figur antippen → Knöpfe (10 Münzen, die häufigsten Sachen), höchstens 3 Felder Abstand
      (`gift` in `server/src/features/together.ts`).
- [x] **Gemeinsames Weltprojekt** (Leuchtturm/Brücke/Festplatz): Beiträge aller füllen einen Balken; fertig gibt es
      eine Belohnung für alle und ein sichtbares Bauwerk.
      *Erledigt:* Leuchtturm in 3 Stufen (`PROJECT_STAGES`), Markt-Reiter „🗼 Leuchtturm“, Baustelle am nächsten
      Uferpunkt beim Markt; fertig dreht sich nachts ein Lichtstrahl.
- [x] Gemeinsame Aufträge, die mehrere zusammen erfüllen (Beitrag wird anteilig belohnt).
      *Erledigt über das Weltprojekt:* jede Stufe belohnt alle, wer etwas gebracht hat, bekommt pro Stück Münzen
      obendrauf (`perItem`). Eigene große Aufträge am Markt wären eine spätere Erweiterung.
- [x] Ein Welt-Ticker oben („Ben hat ein Flugzeug gebaut“), damit man die anderen wahrnimmt.
      *Erledigt:* `news`-Nachricht (Stufe ab 3, Fahrzeug, Tropenfisch, Goldfund, Albumseite, alle Tagesaufgaben,
      Geschenk, Leuchtturm), gezeigt von `client/src/ui/ticker.ts`.
- [x] Sich freundlich vergleichen: **„Diese Woche“** pro Welt – Erfahrung seit Montag, dazu wer am meisten geerntet,
      geangelt, gekocht und geliefert hat. Jede Woche bei null, damit Neue mithalten können.
      *Erledigt:* `countWeek`/`weekValue` (`shared/src/badges.ts`), Nachricht `ranks`, Liste im ☰-Menü.

## 9. Selbstausdruck und Gestalten

**Worum es geht:** In Gemütlich-Spielen ist das Gestalten der eigentliche Langzeitmotor: Der Spieler macht seinen Ort
schön und zeigt ihn her.

**Stand:** Zäune, Wege, Böden, Vogelscheuche; seit Runde 5 Deko, ein Haus in drei Stufen und eigene Farben.

**Aufgaben:**
- [x] Deko-Gegenstände: Blumenbeete (verschiedene Farben), Bank, Laterne (leuchtet nachts), Brunnen, Hecke.
      *Erledigt:* gebündelt hinter einem Knopf „🌸 Dekorieren“ (`DECO_BUILDS`), Blumenfarbe aus der Lage, Hecken
      verbinden sich, Blumenbeete kann man betreten.
- [x] Eigenes kleines Haus, das man ausbauen kann (Stufe 1–3, sieht jedes Mal anders aus).
      *Erledigt:* Hütte → Häuschen → Landhaus (`house`, `house2`, `house3` in `BUILDS`, jede Stufe `on` der vorigen;
      Abbauen geht eine Stufe zurück).
- [x] Figur anpassen: Hutfarbe und Hemdfarbe wählen (heute aus der ID berechnet; `client/src/figure.ts`).
      *Erledigt:* Farbpunkte im ☰-Menü; Stats-Schlüssel `look` (`lookCode`), alle sehen es sofort (auch am Flugzeug).

## 10. Meisterschaft und Tiefe

**Worum es geht:** Es sollte etwas geben, das man *besser* machen kann, nicht nur *mehr*: Planung, Wege, Timing.

**Aufgaben:**
- [x] Werkzeug-Stufen (Axt, Spitzhacke, Angel): bessere sind schneller oder bringen mehr (`shared/src/items.ts`).
      *Erledigt:* Gute Axt (+1 🪵), Spitzhacke (+1 🪨), Feine Angel (mehr bunte Fische); `TOOLS`, `TOOL_BONUS`, Werkstatt.
- [x] Angeln mit kleinem Geschicklichkeits-Moment (im richtigen Augenblick tippen → besserer Fang).
      *Erledigt:* Schwimmer und „❗“; die Zeit misst der Server (`bite`/`reel`, `REEL_MS`), ohne Tippen gibt es
      einen normalen Fang – kein Druck.
- [x] Rezepte, die Ketten bilden (Mehl → Brot → Kuchen), damit Planen sich lohnt.
      *Erledigt:* Brot + Käse → Belegtes Brot; Suppe + Kuchen + Belegtes Brot → Festmahl (240 🪙).

## 11. Wirtschaft im Gleichgewicht

**Worum es geht:** Geld braucht Quellen *und* Senken. Ohne Senken wird alles billig und Ziele verlieren Wert.

**Stand:** Viele Quellen (Verkauf, Aufträge, Belohnungen), wenige Senken (Fahrzeuge, Raketen, Tiere).

**Aufgaben:**
- [x] Einen Balance-Test schreiben: simulierte Stunden Spiel → wie viele Münzen, wann welches Ziel (unit test mit den
      Tabellen aus `shared/`), damit Änderungen an Preisen nicht aus Versehen alles kippen.
      *Erledigt:* `tests/balance.test.ts` (Ernte pro Stunde, Kochen, Aufträge, Werkstatt, Leuchtturm, erste Stunde).
- [ ] Neue Senken mit Freude statt Pflicht: ✅ seltene Deko vom Boot, Hausausbau; offen: Saison-Saatgut,
  Inselerweiterung.
      *Teilweise:* Deko (Blumen kosten Münzen) und Hausausbau gibt es seit Runde 5, Saison-Saat seit Runde 8.
      Seit Runde 12 haben Blumenbeete einen Nutzen: Sie machen den Honig eines Bienenstocks schneller.

## 12. Respekt vor der Zeit des Spielers

**Worum es geht:** Kurze Sitzungen (2–5 Minuten am Handy) müssen sich lohnen; lange Abwesenheit darf nicht bestrafen.
Nichts geht verloren, nichts verdirbt fies.

**Stand:** Pflanzen wachsen weiter, während man weg ist. „✨ Fertig“ zeigt, was zu tun ist.

**Aufgaben:**
- [x] „Willkommen zurück“-Karte: was in der Zeit passiert ist (X reif, Y Eier, Aufträge), mit einem Knopf „alles
      einsammeln“ gehen (die Figur läuft die Runde selbst).
      *Erledigt:* ab 30 Minuten Abwesenheit, Knopf „✨ Alles ernten“ (`welcomeBack` in `ui/rewards.ts`).
- [x] **Push-Benachrichtigungen** (PWA, freiwillig): „Deine Kürbisse sind reif“ – höchstens eine am Tag.
      *Erledigt:* „🔔 Erinnerungen“ im ☰-Menü; reife Pflanzen, Tiere oder Tagesgeschenk, tagsüber, nicht direkt nach
      dem Spielen, nach zwei Wochen Pause nicht mehr; Antippen führt direkt in die Welt (`server/src/push.ts`).

## 13. Klang und Musik

**Worum es geht:** Musik trägt die Stimmung mehr als jede Grafik; Geräusche der Umgebung machen die Welt lebendig.

**Stand:** Viele Effektklänge, keine Musik, keine Umgebungsgeräusche.

**Aufgaben:**
- [x] Ruhige, im Code erzeugte Musik (wenige Akkorde, Pentatonik, langsam wechselnd), anders bei Tag/Nacht/Regen;
      eigener Regler im Menü, getrennt von den Effekten (`client/src/sfx.ts` oder neue `music.ts`).
      *Erledigt:* `client/src/music.ts`, Schalter „🎵 Musik & Inselgeräusche“ im Menü.
- [x] Umgebung: Wellen am Ufer, Vögel am Tag, Grillen nachts, Regenrauschen – leise, je nach Ort der Kamera.
      *Erledigt:* Meer, Vögel, Grillen, Regen (noch nicht abhängig vom Ort der Kamera).

## 14. Zugänglichkeit

**Worum es geht:** Mehr Menschen können spielen, wenn Text groß genug ist, Farbe nicht die einzige Information trägt
und nichts schnelle Reaktionen verlangt.

**Aufgaben:**
- [x] Schriftgröße im Menü einstellbar (klein/mittel/groß); alle Tippflächen mindestens 44 px.
      *Erledigt:* „🔠 Schriftgröße: normal/groß“ im ☰-Menü vergrößert die ganze Bedienung (`ui/comfort.ts`); kleine
      Knöpfe (Listen, ✕, Farben, ☰) haben eine unsichtbar größere Tippfläche von etwa 44 px (`::after` in `index.html`).
- [x] „Weniger Bewegung“ (Konfetti, Wackeln aus) – auch automatisch bei `prefers-reduced-motion`.
- [x] Zustände nicht nur über Farbe zeigen (z. B. reif = Glitzern *und* Symbol).
      *Erledigt:* Reifes funkelt (Form und Bewegung), Tiere tragen Symbole; fremde Tore haben zum roten Knauf ein
      kleines Schloss.

## 15. Leistung und Verlässlichkeit

**Worum es geht:** Ruckeln, lange Ladezeiten oder verlorene Fortschritte zerstören jedes noch so gute Spiel.

**Stand:** Der Client ist ein Paket von ~1,6 MB (≈390 kB gezippt), davon das meiste Phaser. Server speichert und
sichert regelmäßig.

**Aufgaben:**
- [x] Ladebildschirm mit Fortschritt und ein Spieltipp, statt leerer Seite.
      *Erledigt:* laufender Balken und ein Tipp (ab dem zweiten Besuch, in der eigenen Sprache; `index.html`).
- [x] Phaser in eigenes Bündel aufteilen, damit Updates schneller laden (Vite `manualChunks`).
      *Erledigt:* Spielcode 180 kB statt 1,6 MB nach einem Update.
- [x] Bildrate auf schwachen Handys messen (e2e-Test misst schon Frames) und Teilcheneffekte dann drosseln.
      *Erledigt:* `ambient.ts` misst die Bildzeit und zeichnet bei Ruckeln weniger Glitzer, Schmetterlinge und Tropfen.
- [x] Verbindungsabbruch sichtbar und freundlich behandeln („Verbinde neu …“), ohne dass Eingaben verloren gehen.
      *Erledigt:* Bricht die Verbindung ab (z. B. Server-Neustart beim Update), zeigt das Spiel „📡 verbinde neu …“
      und macht bis zu 90 s lang weiter, ohne Umweg über die Lobby (`connect` in `game.ts`). Was in der Lücke
      angetippt wird, wird danach nachgeholt (`held` in `game.ts`).

## 16. Feinschliff und Fehlerfreiheit

**Worum es geht:** Hunderte kleine Dinge: kein Text läuft über, keine Knöpfe ohne Wirkung, keine Sackgassen
(z. B. eingeschlossen hinter eigenem Zaun ohne Tor), Rückgängig für Missgeschicke.

**Aufgaben:**
- [x] „Rückgängig“ für das zuletzt Abgerissene/Weggeworfene (ein paar Sekunden lang, als Knopf im Toast).
      *Erledigt:* Weggeworfenes – ohne Rückfrage, dafür 30 s lang „↩ Rückgängig“ im Toast (`undrop`).
      Abgebautes ebenso, auch eine ganze gewischte Reihe und ein Bienenstock samt Honig (`unremove`).
- [x] Sackgassen-Prüfung: Spieler steckt fest → „🏠 Nach Hause“ im Menü teleportiert zum Start.
      *Erledigt:* „🏠 Zurück zum Start“ im ☰-Menü (`home` in `server/src/world.ts`).
- [x] Inselgenerator: vom Startplatz muss ein freier Weg zum Ufer führen (ein Test fand Inseln, auf denen Bäume
      und Felsen den Start einschließen; `server/src/worldgen.ts`, mit Wegsuche prüfen und notfalls Bäume entfernen).
      *Erledigt:* `shorePath` schlägt notfalls einen geraden Weg zum Wasser frei; ein Test prüft 40 Inseln.
- [x] Browser-Fehler automatisch an den Server melden (kleiner Endpunkt, ohne persönliche Daten).
      *Erledigt:* `/api/report`, ohne Namen gespeichert, im Admin-Bereich unter „💬 Meldungen“ (`server/src/reports.ts`).
- [x] Kein Nachdenken darüber, wohin mit den Sachen (Rückmeldung des Besitzers: Rucksack voll, zwischen Lagerhaus,
      Markt, Traktor und Anhänger hin und her – „so macht das keinen Spaß“).
      *Erledigt:* ein Vorrat für alles; Lagerhaus +500, Anhänger +100, Flugzeug +150 Platz, wo sie auch stehen
      (`roomOf` in `shared/src/items.ts`, Speicherversion 4 legt Lager und Ladung zusammen).

## 17. Messen und Zuhören

**Worum es geht:** Gute Spiele werden durch Beobachten besser: Wo hören Spieler auf? Welches Ziel bleibt liegen?

**Aufgaben:**
- [x] Anonyme Zähler auf dem Server (wie viele Spieler erreichen Ziel 1, 5, 10 …; wie lange dauert Stufe 2) – nur
      Summen, keine Personen; sichtbar im Admin-Bereich.
      *Erledigt:* Admin → „📊 Zahlen“: Spieler aktiv heute/Woche, Inseln nach Zielen und Stufen, wo sie stehen
      bleiben, Summen (`server/src/numbers.ts`, aus den Spielständen berechnet, nichts gespeichert).
- [x] Im Menü ein Knopf „💬 Idee oder Fehler melden“ (führt zur GitHub-Issue-Seite oder speichert eine kurze Nachricht).
      *Erledigt:* speichert die Nachricht auf dem Server; Admins lesen sie unter „💬 Meldungen“.

---

## Reihenfolge für die Umsetzung

Jede Runde ist ein Prompt groß und für sich spielbar. Am meisten Wirkung für wenig Aufwand zuerst.

1. ✅ **Runde 1 – Gefühl und Einstieg:** Baum wackelt/kippt, Stein bröckelt, Tipp-Ring, Vibration (2);
   geführter Start mit Pfeil, Tagesgeschenk erst nach dem ersten Ziel, schnelle erste Ernte (4);
   mildere Serie (6); „Willkommen zurück“-Karte (12); „Weniger Bewegung“ (14).
2. ✅ **Runde 2 – Jeden Tag etwas Neues:** Tagesaufgaben (3), Marktpreise des Tages (1), kleine Ereignisse (7),
   Sammelalbum (6), endlose Ziele (3).
3. ✅ **Runde 3 – Klang:** Musik und Umgebungsgeräusche (13).
4. ✅ **Runde 4 – Miteinander:** Geschenke, Welt-Ticker, gemeinsames Weltprojekt (8).
5. ✅ **Runde 5 – Gestalten:** Deko, Haus, Figur anpassen (9).
6. ✅ **Runde 6 – Tiefe:** Werkzeug-Stufen, Angel-Moment, Rezeptketten (10), Balance-Test (11).
7. ✅ **Runde 7 – Bewegung:** Vorhersage der eigenen Figur, gleitende Mitspieler, gerade Wege, Anfahren und Bremsen,
   gezeichneter Traktor mit schwenkendem Anhänger, Ein-/Aussteigen ohne Sprünge, Landeanflug.
8. ✅ **Runde 8 – Jahreszeiten & Nacht:** eine Jahreszeit pro Woche mit eigenen Farben und Saison-Pflanze, Schnee,
   Herbstlaub, Nachtfisch, Prachtfrucht (6, 7).
9. ✅ **Runde 9 – Komfort:** Ladebildschirm mit Tipp, Rückgängig beim Wegwerfen, Karten-Punkte, Fehler und Ideen
   an den Server, größere Schrift (13, 14, 15, 16, 17).
10. ✅ **Runde 10 – Pflege und Messen:** Gießkanne und Regen gießt (1), Admin-Zahlen (17), weniger Effekte auf
    langsamen Handys (15), Admin-Bereich wieder erreichbar.
11. ✅ **Runde 11 – Klarheit:** voller Rucksack erklärt sich mit „Alles ins Lagerhaus“ (16), „Was ist das?“ per
    Finger halten und Ränder in der Farbe des Erbauers (5), Namen statt „jemand anderes“.
12. ✅ **Runde 12 – Bienen:** Bienenstock mit Honig, Blumenbeete machen ihn schneller (11), Honigkuchen (10),
    summende Bienen (2).
13. ✅ **Runde 13 – Abzeichen und diese Woche:** zwölf Abzeichen in drei Stufen mit Belohnung, eine
    Wochen-Rangliste pro Welt (Erfahrung seit Montag, Bester je Kategorie) (3, 8).
14. ✅ **Runde 14 – Erinnerungen:** Push-Benachrichtigungen, freiwillig, höchstens eine am Tag (12).
15. ✅ **Runde 15 – Weiterbauen:** nach dem Leuchtturm eine Windmühle und ein Hafen, fertige Bauwerke helfen allen
    für immer (mehr Fische nachts, billigeres Brot, mehr für Aufträge) (8); Münzen nicht mehr bei 9999 abgeschnitten (16).
16. ✅ **Runde 16 – Ein Vorrat:** keine Rucksack-, Lager- und Ladungs-Jonglage mehr – alles an einem Ort,
    Lagerhaus/Anhänger/Flugzeug geben nur Platz; voll → „🏪 Zum Markt“ (16, 5).
17. ✅ **Runde 17 – Mehr Überblick:** Vorrat nur mit dem, was man hat, Verkaufen-Knopf darin, Ansage bei mehr Platz,
    Warnfarbe kurz vor voll, lieferbare Aufträge oben und markiert, Markt aus der Ferne kompakter (5, 16).
18. ✅ **Runde 18 – Schweine und Trüffel:** ein Tier, das Karotten frisst und am Wald schneller ist (Bäume stehen
    lassen lohnt sich), Trüffelbrot, Albumseite „Im Wald“ (7, 10, 11).
19. ✅ **Runde 19 – Strand und Schatz:** Strandgut, Flaschenpost mit Schatzkarte, Truhe ausgraben, Albumseite
    „Am Strand“, Tagesaufgabe; ein neuer Spieler sieht beim Start seine Insel statt eines vollen Menüs (4, 7).
20. ✅ **Runde 20 – Ein Markt, den man versteht:** vier Reiter mit je einer Aufgabe, keine Erklärtexte, jede Zeile
    erklärt sich selbst, Kaufen nach Gruppen; der Vorrat genauso mit drei Reitern (Sachen · Tiere · Ausrüstung) (5, 16).
21. ✅ **Runde 21 – Besuchsboot und Ordnung:** Tageswunsch und seltene Deko (Zwerg, Sonnenschirm, Lagerfeuer,
    Springbrunnen) als neue Münzsenke; ☰-Menü in vier Reiter (Insel · Sammlung · Figur · Mehr); „Heute“-Zeile in zwei
    lesbaren Zeilen; Fehlerkorrekturen aus einem Code-Review (Verbindungsabbrüche, Fahrzeugverkauf, Bienenstöcke
    anderer beim Alles-Ernten) (5, 7, 11, 16).
22. ✅ **Runde 22 – Begleiter:** Hund, Katze, Entchen oder Häschen, einmal gekauft (Münzsenke mit Freude), läuft
    hinterher und ist für alle sichtbar; Bauen–Abreißen–Bauen bringt keine Erfahrung mehr (9, 11, 16).
23. ✅ **Runde 23 – Schöner:** vier Baum- und drei Felsenarten, runde Ufer, Wellen, Gras wächst über Acker- und
    Wegränder, Flecken in den Wiesen, Fenster leuchten nachts, einheitliche Bedienleisten, eine Insel auf dem
    Startbildschirm; behoben: Schatten liefen ins Nachbarbild (dunkle Striche) (2, 16).
24. ✅ **Runde 24 – Inselbrett:** Mitspieler verkaufen einander Waren (fester Preis, auch wenn der Verkäufer weg ist) –
    das erste, wofür man einander wirklich braucht (8, 11).
25. **Laufend:** Feinschliff (16). Offen: Saison-Saatgut und Inselerweiterung als Münzsenken.

### Ehrliche Einschätzung (Runde 19): Macht das Spiel Spaß?

*Stark:* Die ersten Minuten führen gut (Ziel oben, 👇 zeigt den Baum, schnelle erste Ernte). Es gibt sehr viel zu tun
und für fast alles eine kleine Belohnung; die Welt sieht gemütlich aus und klingt nach Insel. Ziele gibt es auf allen
Zeitskalen (jetzt, heute, Woche, gemeinsame Bauwerke).

*Schwach:* Vieles ist „Zahl wird größer“ – man sammelt, verkauft, kauft, und die Insel selbst hielt keine
Überraschungen bereit (dafür jetzt Strand und Schatz). Mitspieler begegnen sich wenig: Es gibt Geschenke, den Ticker
und das Bauwerk, aber nichts, wofür man *einander braucht*. Und Münzen haben nach den ersten Stunden wenig Ziel.

*Als Nächstes am wirkungsvollsten:* (1) etwas, das man nur zusammen schafft (z. B. ein Besucher, der Dinge wünscht, die
einer allein nicht hat; Tausch zwischen Spielern), (2) Münzen mit Freude ausgeben (seltene Deko, Haustiere, die Insel
erweitern), (3) ein wandernder Händler mit wechselnder seltener Ware.
