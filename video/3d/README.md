# 3D-Clips fürs Präsentationsvideo

Rendert die R1-Szenen des Storyboards mit three.js in Chromium (WebGL, SwiftShader) und ffmpeg. Standard ist dunkel;
hell kommt nur einmal kurz als Funktion vor.

- `out/r1-intro.mp4` (5 s): das R1 dreht sich von rechts nach vorn, die Seitentaste wird gedrückt, der Bildschirm springt
  auf die Aufnahme, die Kamera fährt auf die Nahaufnahme. Mit Titel; `out/r1-intro-clean.mp4` ohne Titel.
- `out/stills/*.png`: dieselbe Nahaufnahme (Front, auf den Bildschirm gezoomt) mit jedem Screen, für die Szenen dazwischen.
  `rec-00` bis `rec-02` sind der laufende Timer (0:00–0:02); das Intro endet auf `rec-00`, der fertige Schnitt zählt
  von dort weiter.
- `out/r1-theme.mp4` (2 s): Nahaufnahme, das helle Design wischt über den dunklen Start (beide nach den Aufnahmen, „History · 2“). Bildunterschrift links neben
  dem Gerät, nie darauf; `out/r1-theme-clean.mp4` ohne.
- `out/r1-end.mp4` (6 s): das R1 auf dunklem Hintergrund, rechts englischer Install-QR und Namensnennung.

Auf dem Bildschirm liegen die echten Screens aus `screenshots/story/` (`node test/story.mjs`).

```bash
cd video/3d
npm install                 # three.js
# r1.glb hierher legen (siehe unten)
node shots.mjs intro && node shots.mjs stills && node shots.mjs theme && node shots.mjs end
```

**Modell:** „Rabbit R1 | AI“ von ItsKevin, https://skfb.ly/oQqqV, Lizenz CC BY 4.0. Es liegt nicht im Repo; von
Sketchfab laden und als `r1.glb` ablegen. Die Namensnennung steht im Abschluss-Clip und gehört auch in die
Videobeschreibung: „R1 3D model: Rabbit R1 | AI by ItsKevin, CC BY 4.0“.

**Material:** Das Modell nutzt ein halbtransparentes Material (`alphaMode: BLEND`). Ohne Anpassung scheinen Gehäuse und
Scrollrad durch und die Achse des Rads wird sichtbar; `scene.html` macht deshalb alle Teile außer dem Kameraglas deckend.
