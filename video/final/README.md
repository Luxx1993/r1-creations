# Präsentationsvideo diktat r1 (fertiger Schnitt)

Setzt das Storyboard zusammen: 66 s, 1920×1080, 30 fps, englische Texte, dunkel. Alles wird aus Code erzeugt, Bild
und Ton.

- `timeline.json`: Szenen, Texte, Bildschirmwechsel, Ton-Effekte. Die Schnitte liegen auf dem Raster der Musik
  (100 BPM, ein Takt = 2,4 s), so fallen Musikwechsel auf Schnitte.
- `compose.html`: ein Bild pro `render(t)`. Ebenen: Anbieter-Laufband, 3D-Clips, R1-Nahaufnahmen, Android-Clip,
  Browserfenster mit Unisono Web, darüber Titel, Bildtext (Wort für Wort eingeblendet) und Bedien-Hinweis unten links.
- `music.py`: Musik und Effekte. Die Noten stehen im Code (MIDI mit mido), gespielt von FluidSynth mit der
  MuseScore-General-SoundFont (gesampelter Flügel, E-Piano, Streicher, E-Bass, Schlagzeug; MIT-Lizenz), gemischt mit
  pedalboard (EQ, Kompressor, Hall, Ducking unter der Bassdrum, Limiter). Keine Glocken. F-Dur, 100 BPM: Klavier-Intro,
  Groove ab 4,8 s, E-Piano ab 14,4 s, Claps und Streicher ab 24 s, Klavier-Melodie ab 36 s (Handy und Web), ruhiger Teil
  über den Schlüsseln, Anstieg über dem Theme, Schlussakkord auf der Endkarte (60 s). Effekte (numpy): Klick bei
  Tastendruck, Ticks beim Scrollrad, zwei weiche „Pops“, wenn eine Notiz ankommt, Rauschen bei Übergängen.
- `prep.py`: macht aus den Clips JPG-Bilder (30 fps) und stellt den Einstellungs-Screen frei (für das Laufband).
- `render.mjs`: rendert alle Bilder in Chromium (4 Seiten parallel), mischt Musik und Effekte mit einer festen,
  gemessenen Verstärkung (Ziel -14 LUFS, Spitzen mindestens 3 dB unter Vollaussteuerung; ergibt -15,8 LUFS, -3,0 dBTP)
  und schreibt `out/diktat-r1.mp4`.

```bash
cd video/final
sudo apt install fluidsynth musescore-general-soundfont && pip install mido pedalboard   # für music.py
mkdir -p fonts && cp /pfad/zu/unisono-diktat/app/src/main/res/font/{manrope_medium,manrope_semibold,manrope_bold,ibm_plex_mono_regular}.ttf fonts/
# vorher: video/3d (intro, stills, theme, end), video/web (capture.mjs), video/android (anim.mjs)
python3 prep.py --web ../web/out --android ../android/out
python3 music.py out
node render.mjs                         # out/diktat-r1.mp4
node render.mjs --frames 7,28.5,44      # einzelne Bilder nach out/check/ zum Prüfen
node render.mjs --mux                   # nur Ton neu mischen, Bilder vom letzten Lauf
```

Namensnennung in der Videobeschreibung: „R1 3D model: Rabbit R1 | AI by ItsKevin, CC BY 4.0“ (steht auch auf der
Endkarte).

**Stimmigkeit:** R1 und Unisono Web zeigen dieselben Aufnahmen. `test/story.mjs` stellt die Uhr des R1 auf 14:38 UTC
und nutzt dieselben Gesprächsdaten wie `video/web/capture.mjs` (0:31, Sprecher B ab 0:08, Merker bei 0:17). Wer die Texte
ändert, ändert sie in beiden Skripten.
