# Ideen und Pläne

Eine Sammlung für später – nichts davon ist versprochen. Was ein Spiel gut macht und was davon als Nächstes
kommt, steht geordnet in [GAME_QUALITY.md](GAME_QUALITY.md). Neue Ideen am besten als GitHub-Issue („💡 Idee“)
oder hier ergänzen. Grob sortiert: oben, was viel bringt und wenig kostet.

## Spiel

- **Benachrichtigungen**: gibt es seit Runde 14 („🔔 Erinnerungen“). Später vielleicht: „Jemand hat dir etwas
  geschenkt“, „Der Leuchtturm ist fertig“ – aber nie mehr als eine am Tag.
- **Handel zwischen Spielern**: Dinge anbieten und tauschen, ein gemeinsamer Marktplatz pro Welt.
- **Gemeinsame Weltziele**: gibt es seit Runde 4 und 15 (Leuchtturm, Windmühle, Hafen). Später vielleicht: weitere
  Bauwerke (Brücke zur Felseninsel, Gewächshaus), wechselnde Wochenziele für die ganze Welt.
- **Haus und Deko**: ein eigenes Haus, Blumen, Bänke, Laternen, Wege – Belohnung fürs Gestalten.
- **Jahreszeiten**: Frühling bis Winter mit anderen Pflanzen, Schnee, Festtagen.
- **Mehr Tiere und Produkte**: Pferd zum Reiten, Enten am Teich. (Bienen gibt es seit Runde 12, Schweine mit
  Trüffeln seit Runde 18.)
- **Werkzeug-Stufen**: bessere Axt/Spitzhacke/Angel, die schneller sind oder mehr bringen.
- **Erfolge**: gibt es seit Runde 13 (zwölf Abzeichen, Wochen-Rangliste). Später vielleicht: seltene Abzeichen
  (z. B. „alle Albumseiten“), ein Abzeichen neben dem Namen zeigen.
- **Besuche**: die Insel eines Freundes anschauen, Geschenke dalassen.
- **Musik**: ruhige Melodie, die sich mit Tageszeit und Wetter ändert (auch im Code erzeugt).
- **Wandernder Händler / Besucher**: kommt ab und zu an den Strand, bringt seltene Ware oder wünscht sich etwas,
  das man am besten gemeinsam besorgt. (Strandgut und Schatzsuche gibt es seit Runde 19.)
- **Chat** mit kurzen Nachrichten (mit Schutz vor Missbrauch).
- **Mini-Spiel beim Angeln** (im richtigen Moment tippen).

## Technik

- Passwort zurücksetzen (per E-Mail oder durch den Admin – Admin geht schon).
- Sicherungen automatisch auch außerhalb des Servers ablegen (z. B. Objektspeicher).
- Fehlerberichte aus dem Browser sammeln (die Seite zeigt Fehler schon an; ein kleiner Endpunkt könnte sie speichern).
- Datenbank statt JSON-Dateien, wenn es viele Welten werden (`WorldStore` ist schon die Schnittstelle dafür).
