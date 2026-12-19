# diktat r1

[Deutsch](README.md) · English

**The R1 add-on for diktat.** diktat is a small dictation toolkit: you speak, an AI tidies the text, and you use it
wherever you write. The R1 creation is the pocket recorder for it: hold the side button, talk, let go. The text lands
in the same account as everything else, so you copy or edit it later on your phone or computer.

| Part | What it does |
| --- | --- |
| [diktat for Android](https://github.com/Luxx1993/unisono-diktat) | Dictate into any app (floating button, voice input for your keyboard). English UI. |
| [Unisono Web](https://unisono-app-seven.vercel.app/) | Account, key vault, history, transcripts, glossary and styles in the browser. German UI. |
| **diktat r1** (this) | Record on the go: notes and meetings, text goes to the account, audio stays on the R1. |

It also works on its own: type your keys on the R1 and the text stays on the device.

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

## How the pieces connect

- Sign in once on the R1 with your Unisono account (Settings › Connect account, then the sync password). The R1 gets
  your keys from the account's encrypted vault, plus your glossary, replacements, styles and provider choice.
- Notes go to the account's dictation history, long recordings to its transcripts. Both show up in Unisono Web, ready
  to copy or edit. The diktat Android app gets them through its history sync, which is in testing right now
  (current test build), as is the "from R1" label in Unisono.
- A word you add to the glossary in Unisono is used by the R1 the next time it syncs.

## Providers and keys

You bring your own API keys. The creation calls the providers directly from the R1; there is no server in between.

- **Speech to text:** ElevenLabs Scribe, OpenAI, AssemblyAI Universal, Deepgram Nova, Gladia Solaria, Mistral Voxtral,
  Google Gemini and more.
- **Clean-up AI:** Claude (Anthropic), GPT (OpenAI), Gemini (Google), Mistral, and many more models through OpenRouter
  and others, or off.

Only providers a browser can reach directly (CORS) are listed. Local servers such as Ollama are not reachable from the R1.

How the keys get onto the R1:

1. **From your account (recommended):** set up your keys once in Unisono Web, then sign in on the R1 (see above).
2. **Type them:** Settings › Type a key, on the R1 keyboard. One key for speech to text and one for the AI are enough
   to start. Without an account the text stays on the R1.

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
