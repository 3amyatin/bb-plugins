# ElevenLabs Scribe

Voice input for bb through [ElevenLabs Scribe](https://elevenlabs.io/docs/overview/capabilities/speech-to-text).
The plugin registers an AI service for bb's `voice` task: the composer
microphone (browser and iOS app) sends its recording to the bb server, and
the plugin has ElevenLabs turn it into text. Scribe is strong on Russian,
German and speech that mixes languages, and detects the language of every
recording.

- Id: `elevenlabs-scribe` · tag prefix `elevenlabs-scribe/`
- Needs: bb 0.51.0+, an ElevenLabs API key with **Speech to Text** access
- Costs: ElevenLabs bills per minute of audio; key terms add 20%

## Install

```sh
bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-scribe --tag-prefix elevenlabs-scribe/
```

## Setup

The steps after installing (key, checks, turning on voice input) are in
[INSTALL.md](INSTALL.md). They are written for coding agents and read fine by
hand. The repository's [INSTALL.md](../../INSTALL.md) covers what is the same
for every plugin.

## Fallback to another voice service

When the key's credits run out (ElevenLabs `quota_exceeded`), the plugin
reports itself not ready for 15 minutes; when ElevenLabs does not answer,
answers 5xx or 429, for 2 minutes. A successful request ends the pause.

With voice input set to **Automatic** (`bb settings ai-services set voice
automatic`), bb tries every voice service in turn and skips one that is not
ready or fails, so another service, such as Codex, takes over. bb's own
cloud service, when signed in and on, is always tried first, then plugins by
id. With voice set to this plugin only, there is no fallback: a paused
plugin answers with the reason.

## Settings

| Key | Default | Meaning |
| --- | --- | --- |
| `apiKey` | empty | Secret. Empty: `ELEVENLABS_API_KEY` of the bb server. |
| `model` | `scribe_v3` | `scribe_v3` or `scribe_v2`. |
| `language` | empty | ISO 639 code (`ru`, `de`, ...) to force one language; empty detects. |
| `keyterms` | empty | Names Scribe should spell right, one per line (≤5 words, ≤50 characters each). |
| `noVerbatim` | on | Leave out filler words, false starts and noises. |
| `endpoint` | default | Default, EU data residency (plans that include it), or US API address. |

Change with `bb plugin config elevenlabs-scribe set <key> <value>` or in the
settings page.

## Security

- The key is used only on the server; the browser never receives it.
- Requests go only to the listed ElevenLabs addresses, with a listed model;
  redirects are refused; a request times out after 120 s.
- Recordings over 50 MB are refused before anything is sent.
- Upstream error details are cut to 300 characters and never contain the key.
- Recordings go to ElevenLabs and are not stored by the plugin. While the
  plugin is paused, bb sends them to the next voice service instead, if
  voice input is set to Automatic.
