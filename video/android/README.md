# diktat-Android-Szene (Szene 8)

`start.html` ist ein Nachbau des Start-Tabs von diktat (`app/main/StartTab.kt`, Entwurf 3), Maße in dp, Schrift in sp
mal Schriftgröße 1,12. Abgeglichen mit einem Screenshot vom S24 (Dezember 2026); die englischen Texte stammen aus
`app/src/main/res/values/strings.xml`. `anim.mjs` filmt ihn dunkel und englisch: die Notiz vom R1 schiebt sich oben
in „Recent dictations“.

```bash
cd video/android
mkdir -p fonts && cp /pfad/zu/unisono-diktat/app/src/main/res/font/*.ttf fonts/
node anim.mjs out          # out/android-note.mp4 (4,5 s, 1920×1080, 25 fps)
```

Ersetzen durch eine echte englische Bildschirmaufnahme, sobald der Verlauf-Sync (diktat PR #32) veröffentlicht ist.
