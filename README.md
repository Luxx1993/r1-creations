# diktat r1

Taschen-Diktiergerät auf dem Rabbit R1: aufnehmen, in der Cloud transkribieren, mit KI aufräumen und **nur den Text** im
Unisono-Konto speichern. Weiterbearbeiten und kopieren in Unisono Web oder der Android-App diktat.
Design, Anbieter, Stile und Speicherformat kommen aus Unisono (`unisono-desktop`), die Welle aus dem diktat-Icon.

![Install-QR](qr.png)

R1: Creations-Karte → „add via QR code“ → scannen. Adresse:
`https://luxx1993.github.io/r1-creations/diktat-r1/index-v0.1.0.html`

> Stand 0.1.0: im Browser getestet, auf dem R1 noch nicht. Der Gerätetest (`creation/diktat-r1-test`) hat Aufnahme,
> Tasten, Speicher und Netz bestätigt; Bildschirm-aus und QR-Scan sind noch offen (siehe unten).

## Bedienung

| Taste | Start | Aufnahme | Listen | Ergebnis |
| --- | --- | --- | --- | --- |
| Seitentaste kurz | Aufnahme starten | Stopp | Auswahl öffnen | neue Aufnahme |
| Lang drücken | Einstellungen | Merker setzen | zurück | zurück |
| Scrollrad | runter = Verlauf | – | Auswahl bewegen | Text scrollen |
| Touch | Kugel = Start, Verlauf, Einstellungen | Merker, Stopp | antippen | Aufräumen/Roh, Kopieren, Neu, Mehr |

Ein Doppelklick (zwei `sideClick` in ~50 ms) wird ignoriert. Während eine Aufnahme verarbeitet wird, kann schon die
nächste laufen; sie wartet dann in der Schlange.

## Notiz und Gespräch

| Art | Wann | Verarbeitung | Im Konto |
| --- | --- | --- | --- |
| Notiz | „Art: automatisch“ und unter 3 min, oder fest „Notiz“ | Transkript → Stil (Standard „Aufräumen“) mit der gewählten KI. Bauwesen-Begriffe (VOB, HOAI, Aufmaß, Nachtrag …) und eigene Fachbegriffe gehen in den Prompt. | Tabelle `dictations`, wie ein Diktat aus Unisono |
| Gespräch | ab 3 min, oder fest „Gespräch“ | Transkript mit Sprechern (ElevenLabs `diarize`), Merker als Sprungmarken | Tabelle `transcripts`, wie ein Archiv-Eintrag aus Unisono |

Ersetzungen aus Unisono (z. B. „kah geh“ → „KG“) gelten für Roh- und Aufräumtext.

## Keys und Konto

Keys stehen nie im Code, im Repo oder im Install-QR. Drei Wege auf den R1:

1. **Mit Konto:** Einstellungen → Konto verbinden (E-Mail und Passwort, Google-Login geht in der WebView nicht), dann das
   **Sync-Passwort**. Der R1 entschlüsselt die Keys aus dem Tresor des Kontos wie Unisono Web (PBKDF2 600 000, AES-GCM)
   und holt Fachbegriffe und Ersetzungen. Der entsperrte Schlüssel liegt nur im IndexedDB des R1.
2. **Ohne Konto, per QR:** In Unisono Web „Mit dem R1 verbinden“ (kommt mit dem Unisono-PR), dann auf dem R1
   Einstellungen → QR aus Unisono. Der Code enthält Keys, Anbieter-Einstellungen, Fachbegriffe und Ersetzungen.
3. **Eintippen:** Einstellungen → Key eintippen (OS-Tastatur).

Gespeichert wird in `creationStorage.secure` (verschlüsselt auf dem Gerät), Einstellungen in `creationStorage.plain`, im
Browser `localStorage` (Präfix `diktat_r1_`).

## Speicher

- **Audio bleibt auf dem R1** (IndexedDB `diktat-r1`, Stücke zu 10 s), es wird nie ins Konto geladen.
- Nur die **letzten 10 Aufnahmen** bleiben; ältere werden samt Audio gelöscht (laufende und wartende nie).
- Ohne Netz wartet die Aufnahme und wird jede Minute neu versucht; der Text geht ins Konto, sobald es verbunden ist.

## Anbieter

Alle Unisono-Anbieter mit eigenem Key: Spracherkennung z. B. ElevenLabs (Standard, `scribe_v3`), Gladia, AssemblyAI,
Mistral, OpenAI …; KI z. B. Anthropic (Standard, Claude Haiku 5.5), OpenAI, Mistral, Gemini, Cerebras … oder „aus“.
Nur Anbieter, die der Browser direkt erreicht (CORS); Ollama und eigene Server fehlen, weil sie auf dem R1 nicht
erreichbar sind. ElevenLabs EU-Endpunkt: nur mit Enterprise-Vertrag, daher `api.elevenlabs.io`.

## Offen nach dem Gerätetest

- **Bildschirm aus:** In 4 Minuten ging der Bildschirm nicht aus. Ob die Aufnahme bei ausgeschaltetem Bildschirm
  weiterläuft, steht noch aus. Die App ist auf beides vorbereitet: Stücke alle 10 s, neues Segment beim Einschalten,
  Lücken werden als Merker „Lücke“ markiert.
- **QR-Scan:** stürzte in der Testseite 0.1.0 ab (BarcodeDetector auf dem Video). Hier nur jsQR auf kleinen
  Einzelbildern; Testseite 0.2.0 klärt, was hält.
- Konto-Kopplung per QR (ohne Passwort-Eingabe) braucht eine Supabase Edge Function und kommt erst nach Freigabe.

## Entwickeln

```bash
python3 tools/bundle.py                       # src/index.src.html → index.html + index-v<version>.html
python3 tools/bundle.py --update ../unisono-desktop   # Unisono-Module neu übernehmen (src/unisono, SOURCE)
node test/harness.mjs                         # Chromium 240×282, nachgebaute Anbieter und Konto
FAKE_VIDEO=qr.y4m node test/harness.mjs       # zusätzlich QR über die Kamera
python3 tools/make_qr.py --title "diktat r1" --description "Diktiergerät, Text ins Unisono-Konto" \
  --url https://luxx1993.github.io/r1-creations/diktat-r1/index-v<version>.html --theme "#1F1C1A"
```

`src/unisono/` sind unveränderte Kopien aus `unisono-desktop` (Commit in `src/unisono/SOURCE`). Schriften: Manrope und
IBM Plex Mono (SIL OFL, `src/fonts/OFL.txt`). jsQR 1.4.0 (Apache 2.0).
