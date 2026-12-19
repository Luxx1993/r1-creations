# diktat r1

[Deutsch](README.md) · English

A pocket dictation device for the Rabbit R1. Hold the side button, talk, let go. The recording is transcribed in the
cloud and an AI tidies it up (notes), or you keep the speakers apart (conversations). You get clean text you can copy
or read later. Audio never leaves the R1.

![English install QR](en/qr.png)

On the R1: creations card → "add via QR code" → scan. Address:
`https://luxx1993.github.io/r1-creations/diktat-r1/en/index-v0.2.0.html`

Updating from an older version: uninstall the old card first, then scan the new QR.

## Controls

| Button | Start | Recording | Lists | Result |
| --- | --- | --- | --- | --- |
| Hold side button | start recording | stop | back | new recording |
| Press side button | settings | set a marker | open the selection | back |
| Scroll wheel | down = history | – | move the selection | scroll the text |
| Touch | globe = start, History, Settings | Marker, Stop | tap | Clean up/Raw, Copy, New, More |

The screen may turn off during a recording; it keeps going. Long meetings (1–2 h) work: the audio is saved in 10 s
chunks on the device. While one recording is processed you can already start the next one.

## Note or conversation

| Type | When | What happens |
| --- | --- | --- |
| Note | "Type: auto" and under 3 min, or set to "Note" | Transcript → style (default "Clean up") with the AI you chose. Your glossary goes into the prompt. |
| Conversation | from 3 min, or set to "Conversation" | Transcript with speakers (Speaker A, B …) and your markers as jump points. |

Styles: Clean up, Verbatim, Email, Chat, Memo, or Raw text. The spoken language is detected automatically; you can fix it
in Settings › Language.

## Providers and keys

You bring your own API keys. The creation calls the providers directly from the R1; there is no server in between.

- **Speech to text:** ElevenLabs (default, Scribe v3), AssemblyAI, Gladia, Mistral, OpenAI, Deepgram and others.
- **Clean-up AI:** Anthropic (default, Claude Haiku 5.5), OpenAI, Mistral, Gemini, Cerebras, OpenRouter and others,
  or off.

Only providers a browser can reach directly (CORS) are listed. Local servers such as Ollama are not reachable from the R1.

How the keys get onto the R1:

1. **Type them:** Settings › Type a key. The R1 shows its keyboard. One ElevenLabs key and one Anthropic key are enough to start.
2. **Unisono account:** if you use the Unisono web app, Settings › Connect account (email and password), then the sync
   password. The R1 unlocks the keys from the account's encrypted key vault and also gets your glossary, replacements,
   styles and provider choice. Notes and conversations are then saved as text in the account.

Keys are stored in the R1's encrypted storage (`creationStorage.secure`). They are never in the code, the repository or
the install QR, and the screen never shows them.

## Privacy

- Audio stays on the R1. Only the last 10 recordings are kept; older ones are deleted with their audio.
- The audio goes to the speech-to-text provider you chose, the transcript to the AI you chose, under your own keys
  and their terms.
- Without an account, nothing else leaves the device. With an account, only the text is saved there.
- Offline: the recording waits and is retried every minute.

## Notes

- The English version is a separate install with its own storage. Keys typed into the German version are not shared.
- A few provider model names come from the shared Unisono code and are shortened on the English screen.
- Tested in a desktop browser at 240×282 and, for the German version, on a real R1.

## Origin and licence

Part of [r1-creations](https://github.com/Luxx1993/r1-creations) by Luxx1993. Design, providers and styles come from
Unisono, the wave from the diktat icon. Fonts: Manrope and IBM Plex Mono (SIL OFL, `src/fonts/OFL.txt`).
