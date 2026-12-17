# Ideen und Pläne

Eine Sammlung für später – nichts davon ist versprochen. Neue Ideen am besten als GitHub-Issue („💡 Idee“)
oder hier ergänzen. Grob sortiert: oben, was viel bringt und wenig kostet.

## Spiel

- **Benachrichtigungen** (PWA-Push): „Deine Karotten sind reif“, „Dein Tagesgeschenk wartet“ – holt Spieler zurück.
- **Handel zwischen Spielern**: Dinge anbieten und tauschen, ein gemeinsamer Marktplatz pro Welt.
- **Gemeinsame Weltziele**: z. B. „Baut zusammen eine Brücke zur Felseninsel“ mit Belohnung für alle.
- **Haus und Deko**: ein eigenes Haus, Blumen, Bänke, Laternen, Wege – Belohnung fürs Gestalten.
- **Jahreszeiten**: Frühling bis Winter mit anderen Pflanzen, Schnee, Festtagen.
- **Mehr Tiere und Produkte**: Bienen (Honig), Schweine (Trüffel), Pferd zum Reiten.
- **Werkzeug-Stufen**: bessere Axt/Spitzhacke/Angel, die schneller sind oder mehr bringen.
- **Erfolge** (Abzeichen) und eine Rangliste pro Welt (meiste Ernte, bester Fang …).
- **Besuche**: die Insel eines Freundes anschauen, Geschenke dalassen.
- **Musik**: ruhige Melodie, die sich mit Tageszeit und Wetter ändert (auch im Code erzeugt).
- **Chat** mit kurzen Nachrichten (mit Schutz vor Missbrauch).
- **Mini-Spiel beim Angeln** (im richtigen Moment tippen).

## Technik

- `server/src/world.ts` (≈1300 Zeilen) nach Themen aufteilen: Fahrzeuge, Tiere, Belohnungen, Wege.
- `client/src/main.ts` aufteilen: Leiste oben, Blätter (Rucksack, Markt …), Belohnungskarten.
- Anfragen begrenzen (rate limiting) für alle Nachrichten, nicht nur Emotes.
- Passwort zurücksetzen (per E-Mail oder durch den Admin – Admin geht schon).
- Sicherungen automatisch auch außerhalb des Servers ablegen (z. B. Objektspeicher).
- Fehlerberichte aus dem Browser sammeln (die Seite zeigt Fehler schon an; ein kleiner Endpunkt könnte sie speichern).
- Datenbank statt JSON-Dateien, wenn es viele Welten werden (`WorldStore` ist schon die Schnittstelle dafür).
