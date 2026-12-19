# 3D-Clips fürs Präsentationsvideo

Rendert die zwei R1-Szenen des Storyboards mit three.js in Chromium (WebGL, SwiftShader) und ffmpeg:

- `out/r1-intro.mp4` (5 s): das R1 dreht sich von rechts nach vorn, die Seitentaste wird gedrückt, der Bildschirm springt
  auf die Aufnahme, Kamera fährt heran. Mit Titel; `out/r1-intro-clean.mp4` ohne Titel.
- `out/r1-end.mp4` (6 s): das R1 auf Papier-Hintergrund, rechts englischer Install-QR und Namensnennung.

Auf dem Bildschirm liegen die echten Screens aus `screenshots/story/` (`node test/story.mjs`).

```bash
cd video/3d
npm install                 # three.js
# r1.glb hierher legen (siehe unten)
node shots.mjs intro && node shots.mjs end
```

**Modell:** „Rabbit R1 | AI“ von ItsKevin, https://skfb.ly/oQqqV, Lizenz CC BY 4.0. Es liegt nicht im Repo; von
Sketchfab laden und als `r1.glb` ablegen. Die Namensnennung steht im Abschluss-Clip und gehört auch in die
Videobeschreibung: „R1 3D model: Rabbit R1 | AI by ItsKevin, CC BY 4.0“.
