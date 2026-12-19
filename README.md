# diktat r1 · Gerätetest

Kleine Test-Creation vor dem Bau von **diktat r1** (Diktiergerät auf dem Rabbit R1, Text im Unisono-Konto).
Sie beantwortet am echten Gerät die Fragen, von denen der Aufbau abhängt. Design und Welle aus Unisono/diktat.

![Install-QR](qr.png)

R1: Creations-Karte → „add via QR code“ → scannen. Adresse: `https://luxx1993.github.io/r1-creations/diktat-r1-test/index-v0.1.0.html`

## Was du testest (ca. 15 Minuten)

1. **Bildschirm aus:** Seitentaste kurz drücken (oder Kreis antippen) startet die Aufnahme. Etwas sprechen oder
   Radio laufen lassen, den R1 hinlegen und den Bildschirm ausgehen lassen. Nach etwa 10 Minuten einschalten,
   Seitentaste kurz drücken = Stopp. Zwischendurch lang drücken = Merker.
2. **Ergebnis fotografieren:** Karte „Test Bildschirm aus“ mit dem Scrollrad ganz durchscrollen (Urteil, Pegel-Grafik,
   Zeilen darunter). Die grau hinterlegten Stellen in der Grafik sind die Zeit mit ausgeschaltetem Bildschirm; flache
   Balken dort heißen: das Mikrofon war stumm.
3. **QR:** „QR scannen“ und einen beliebigen QR-Code vor die Kamera halten.
4. **Netz:** „Prüfen“. Erwartet ist „erreichbar (401 …)“ für ElevenLabs und Anthropic (kein Key mitgeschickt) und
   „erreichbar (200 …)“ für das Unisono-Konto.
5. Karten **Gerät** und **Tasten** fotografieren. Oben: Ist die Zeile „▲ 0 px · sichtbar?“ zu sehen oder liegt die
   R1-Leiste darüber?

Wird die Creation während der Aufnahme beendet, wertet sie die abgebrochene Aufnahme beim nächsten Öffnen aus.

## Was die Seite misst

| Messung | Bedeutung |
| --- | --- |
| Stücke bei Bildschirm aus | MediaRecorder liefert alle 10 s ein Stück in IndexedDB. Kommen Stücke, während die Seite versteckt ist, läuft die Aufnahme weiter. |
| Dauer (Uhr) gegen Dauer (Audio) | Audio wird dekodiert. Fehlt Zeit, hat der R1 den Recorder eingefroren. |
| JS-Pause (Herzschlag) | Ein Timer alle 2 s. Fehlende Schläge = JavaScript stand still. |
| Segmente | Stoppte das Mikrofon, startet beim Einschalten ein neues Segment (so macht es später auch diktat r1). |
| Format | Was `MediaRecorder` liefert, z. B. `audio/webm;codecs=opus` (nimmt ElevenLabs Scribe direkt an). |
| QR | `BarcodeDetector` wenn vorhanden, sonst jsQR (`jsqr-1.4.0.js`, Apache 2.0). |

Audio bleibt nur auf dem Gerät (IndexedDB, die letzten 10 Aufnahmen). Es wird nichts hochgeladen.

## Entwickeln

- Quelle: `src/index.src.html`. `python3 tools/bundle.py` bettet die Schriften ein (Manrope, IBM Plex Mono aus
  unisono-desktop, SIL OFL, `src/fonts/OFL.txt`) und schreibt `index.html` und `index-v<Version>.html`.
- Test: `FAKE_VIDEO=qr.y4m node test/harness.mjs` (Chromium 240×282 mit künstlichem Mikrofon und Kamera).
- Desktop: Leertaste = Seitentaste, L halten = lang drücken, Pfeile = Scrollrad.
