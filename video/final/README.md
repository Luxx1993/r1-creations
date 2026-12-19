# Präsentationsvideo diktat r1 (fertiger Schnitt)

Setzt das Storyboard zusammen: 66 s, 1920×1080, 30 fps, englische Texte, dunkel. Alles wird aus Code erzeugt, Bild
und Ton.

- `timeline.json`: Szenen, Texte, Bildschirmwechsel, Ton-Effekte. Die Schnitte liegen auf dem Raster der Musik
  (100 BPM, ein Takt = 2,4 s), so fallen Musikwechsel auf Schnitte.
- `compose.html`: ein Bild pro `render(t)`. Ebenen: Anbieter-Laufband, 3D-Clips, R1-Nahaufnahmen, Android-Clip,
  Browserfenster mit Unisono Web, darüber Titel, Bildtext (Wort für Wort eingeblendet) und Bedien-Hinweis unten links.
- `music.py`: Musik und Effekte, nur mit numpy synthetisiert (keine Samples, keine Lizenzfragen). F-Dur, ruhiger
  elektronischer Bett-Track; Beat ab 4,8 s, Hi-Hats ab 24 s, Melodie ab 36 s (Handy und Web), Pause und Anstieg über
  Schlüssel und Theme, Schlussakkord auf der Endkarte. Effekte: Klick bei Tastendruck, Ticks beim Scrollrad, Ping
  wenn eine Notiz ankommt, Rauschen bei Übergängen.
- `prep.py`: macht aus den Clips JPG-Bilder (30 fps) und stellt den Einstellungs-Screen frei (für das Laufband).
- `render.mjs`: rendert alle Bilder in Chromium (4 Seiten parallel), mischt Musik und Effekte (-14 LUFS) und schreibt
  `out/diktat-r1.mp4`.

```bash
cd video/final
mkdir -p fonts && cp /pfad/zu/unisono-diktat/app/src/main/res/font/{manrope_medium,manrope_semibold,manrope_bold,ibm_plex_mono_regular}.ttf fonts/
# vorher: video/3d (intro, stills, theme, end), video/web (capture.mjs), video/android (anim.mjs)
python3 prep.py --web ../web/out --android ../android/out
python3 music.py out
node render.mjs                         # out/diktat-r1.mp4
node render.mjs --frames 7,28.5,44      # einzelne Bilder nach out/check/ zum Prüfen
```

Namensnennung in der Videobeschreibung: „R1 3D model: Rabbit R1 | AI by ItsKevin, CC BY 4.0“ (steht auch auf der
Endkarte).
