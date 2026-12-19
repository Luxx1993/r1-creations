# diktat r1

Deutsch · [English](README.en.md)

**Die R1-Erweiterung zu diktat.** Taschen-Diktiergerät auf dem Rabbit R1: aufnehmen, in der Cloud transkribieren, mit
KI aufräumen und **nur den Text** im Unisono-Konto speichern. Weiterbearbeiten und kopieren in
[Unisono Web](https://unisono-app-seven.vercel.app/) oder der Android-App [diktat](https://github.com/Luxx1993/unisono-diktat).
Ohne Konto geht es auch (Keys eintippen), dann bleibt der Text auf dem R1.
Design, Anbieter, Stile und Speicherformat kommen aus Unisono (`unisono-desktop`), die Welle aus dem diktat-Icon.

![Install-QR](qr.png)

R1: Creations-Karte → „add via QR code“ → scannen. Adresse:
`https://luxx1993.github.io/r1-creations/diktat-r1/index-v0.2.0.html`

Englische Fassung: [`en/qr.png`](en/qr.png), Adresse `…/diktat-r1/en/index-v0.2.0.html`.

> Stand 0.2.0: deutsch und englisch. 0.1.3 läuft auf dem R1 (Test am 19.12.2026). Der Gerätetest (`creation/diktat-r1-test`) hat Aufnahme,
> Tasten, Speicher und Netz bestätigt, und die Aufnahme läuft bei ausgeschaltetem Bildschirm weiter.

## Bedienung

| Taste | Start | Aufnahme | Listen | Ergebnis |
| --- | --- | --- | --- | --- |
| Lang drücken | Aufnahme starten | Stopp | zurück | neue Aufnahme |
| Seitentaste kurz | Einstellungen | Merker setzen | Auswahl öffnen | zurück |
| Scrollrad | runter = Verlauf | – | Auswahl bewegen | Text scrollen |
| Touch | Kugel = Start, Verlauf, Einstellungen | Merker, Stopp | antippen | Aufräumen/Roh, Kopieren, Neu, Mehr |

Ein Doppelklick (zwei `sideClick` in ~50 ms) zählt als ein Klick, also ein Merker. Während eine Aufnahme verarbeitet wird, kann schon die
nächste laufen; sie wartet dann in der Schlange.

## Notiz und Gespräch

| Art | Wann | Verarbeitung | Im Konto |
| --- | --- | --- | --- |
| Notiz | „Art: automatisch“ und unter 3 min, oder fest „Notiz“ | Transkript → Stil (Standard „Aufräumen“) mit der gewählten KI. Bauwesen-Begriffe (VOB, HOAI, Aufmaß, Nachtrag …) und eigene Fachbegriffe gehen in den Prompt. | Tabelle `dictations`, wie ein Diktat aus Unisono |
| Gespräch | ab 3 min, oder fest „Gespräch“ | Transkript mit Sprechern (ElevenLabs `diarize`), Merker als Sprungmarken | Tabelle `transcripts`, wie ein Archiv-Eintrag aus Unisono |

Ersetzungen aus Unisono (z. B. „kah geh“ → „KG“) gelten für Roh- und Aufräumtext.

## Keys und Konto

Keys stehen nie im Code, im Repo oder im Install-QR. Zwei Wege auf den R1:

1. **Mit Konto:** Einstellungen → Konto verbinden (E-Mail und Passwort, Google-Login geht in der WebView nicht), dann das
   **Sync-Passwort**. Der R1 entschlüsselt die Keys aus dem Tresor des Kontos wie Unisono Web (PBKDF2 600 000, AES-GCM)
   und holt Fachbegriffe und Ersetzungen. Der entsperrte Schlüssel liegt nur im IndexedDB des R1.
   Außerdem liest er die Einstellungen aus dem Konto (Tabelle `settings`, nur lesen): Anbieter-Einstellungen (Region,
   Azure-Endpunkt), eigene Stile und die Auswahl im Diktat (Engine, Modell, KI, KI-Modell, Stil). Die Auswahl gilt,
   sobald der Key des Anbieters da ist; eine Auswahl auf dem R1 bleibt, bis sie sich in Unisono wieder ändert.
2. **Eintippen:** Einstellungen → Key eintippen (OS-Tastatur), auch ohne Konto.

Die Anmeldung braucht es nur einmal. Eine Übergabe per QR-Code ist vorerst gestrichen: `BarcodeDetector` lässt die
Creation abstürzen, und das Kamerabild des R1 steht auf dem Kopf (Gerätetest, `creation/diktat-r1-test`).

Gespeichert wird in `creationStorage.secure` (verschlüsselt auf dem Gerät), Einstellungen in `creationStorage.plain`, im
Browser `localStorage` (Präfix `diktat_r1_`).

## Sprachen

Eine Quelle, zwei Fassungen: `index-v<version>.html` (deutsch) und `en/index-v<version>.html` (englisch, gleiche Datei).
Die Sprache kommt aus dem Pfad (`/en/`) oder `?lang=en`. Auf Englisch: alle Texte über `t()` und die Tabelle `EN`,
englische Stile und Prompt (`<text>`-Tags statt `<diktat>`), Sprache der Spracherkennung „automatisch“, keine
Bauwesen-Begriffe. Die englische Fassung hat eigenen Speicher (Präfix `diktat_r1_en_`, IndexedDB `diktat-r1-en`).
Modellnamen und Fehlermeldungen aus den Unisono-Modulen sind deutsch; auf Englisch fällt der Zusatz in Klammern weg und
die bekannten Meldungen werden übersetzt (`MODULE_EN`).

## Speicher

- **Audio bleibt auf dem R1** (IndexedDB `diktat-r1`, Stücke zu 10 s), es wird nie ins Konto geladen.
- Nur die **letzten 10 Aufnahmen** bleiben; ältere werden samt Audio gelöscht (laufende und wartende nie).
- Ohne Netz wartet die Aufnahme und wird jede Minute neu versucht; der Text geht ins Konto, sobald es verbunden ist.

## Anbieter

Alle Unisono-Anbieter mit eigenem Key: Spracherkennung z. B. ElevenLabs Scribe, OpenAI, AssemblyAI Universal, Deepgram
Nova, Gladia Solaria, Mistral Voxtral, Google Gemini …; KI z. B. Claude (Anthropic), GPT (OpenAI), Gemini, Mistral und
viele weitere über OpenRouter … oder „aus“.
Nur Anbieter, die der Browser direkt erreicht (CORS); Ollama und eigene Server fehlen, weil sie auf dem R1 nicht
erreichbar sind. Microsoft Azure geht, wenn der Endpunkt im Konto steht. KI-Modelle: die festen aus Unisono plus die
Liste des Anbieters, live geladen wie in Unisono (OpenRouter, Together AI, DeepInfra, OpenAI …); Auswahl in einer
Liste mit dem Scrollrad. Ein in Unisono von Hand eingetragenes Modell bleibt wählbar. ElevenLabs EU-Endpunkt: nur mit Enterprise-Vertrag, daher `api.elevenlabs.io`.

## Lange Aufnahmen

Meetings von 1–2 h: Der Bildschirm darf ausgehen, die Aufnahme läuft weiter (Gerätetest bestätigt). Zur Sicherheit
gehen alle 10 s Stücke in IndexedDB; stoppt das Mikrofon doch einmal, beginnt beim Zurückkommen ein neues Segment und
die Lücke wird als Merker „Lücke“ markiert.

## Offen

- Notizen und Gespräche vom R1 in der Android-App diktat: ab 0.1.4 tragen Notizen die Herkunft `device: 'r1'`; die
  Anzeige kommt mit dem Verlaufs-Abgleich in diktat (Android) und Unisono.
- QR-Übergabe (Keys ohne Konto, Konto-Kopplung) ist vorerst gestrichen, siehe oben.

## Entwickeln

```bash
python3 tools/bundle.py                       # src/index.src.html → index.html + index-v<version>.html, dasselbe unter en/
python3 tools/bundle.py --update ../unisono-desktop   # Unisono-Module neu übernehmen (src/unisono, SOURCE)
node test/harness.mjs                         # Chromium 240×282, nachgebaute Anbieter und Konto
node test/story.mjs                           # Screens fürs Präsentationsvideo (englisch, 2×) → screenshots/story/
python3 tools/make_qr.py --title "diktat r1" --description "Diktiergerät, Text ins Unisono-Konto" \
  --url https://luxx1993.github.io/r1-creations/diktat-r1/index-v<version>.html --theme "#1F1C1A"
python3 tools/make_qr.py --title "diktat r1" --description "Pocket dictation: speak, AI tidies the text" \
  --url https://luxx1993.github.io/r1-creations/diktat-r1/en/index-v<version>.html \
  --icon-url https://luxx1993.github.io/r1-creations/diktat-r1/icon.png --theme "#1F1C1A" --out en/qr.png
```

Der Test prüft auch die englische Fassung: jeder Text hat eine Übersetzung, nichts Deutsches auf dem Schirm, englischer
Prompt. Neue Texte immer mit `t('…')` schreiben und in `EN` eintragen.

`src/unisono/` sind unveränderte Kopien aus `unisono-desktop` (Commit in `src/unisono/SOURCE`). Schriften: Manrope und
IBM Plex Mono (SIL OFL, `src/fonts/OFL.txt`).
