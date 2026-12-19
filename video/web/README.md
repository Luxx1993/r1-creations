# Unisono-Web-Aufnahmen (Szenen 8 und 9)

`capture.mjs` filmt zwei kurze Clips von Unisono Web, englisch und dunkel:

- `web-history.mp4`: die Notiz vom R1 schiebt sich oben in den Diktat-Verlauf, danach `web-note-open.png` (Notiz geöffnet).
- `web-archive.mp4`: das Gespräch vom R1 schiebt sich oben ins Archiv, danach `web-transcript.png` (Sprecher).

Das Skript stellt einen Unisono-Web-Checkout bereit, sperrt alle Anfragen nach außen und legt nur Beispieltexte und
Platzhalter-Keys an. Die Bilder werden einzeln weitergeschaltet (Animationen angehalten und je Bild gesetzt), deshalb
läuft die Bewegung mit 25 fps ruckelfrei.

```bash
node video/web/capture.mjs /pfad/zu/unisono-desktop out [history|archive]
```

Der Checkout braucht die englische Oberfläche (Unisono PR #32) und die R1-Herkunft im Verlauf (PR #31). Solange beide
nicht gemergt sind, lokal zusammenführen; die Zeile „· Rabbit R1“ braucht dann eine zusätzliche Übersetzungszeile in
`js/i18n/dictation.js`.
