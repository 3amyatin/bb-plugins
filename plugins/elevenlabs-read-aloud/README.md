# ElevenLabs Read Aloud

**Read aloud** for bb: an action on every assistant message (and on text
selected in one) that speaks it with [ElevenLabs text to speech](https://elevenlabs.io/docs/overview/capabilities/text-to-speech),
in the browser and in the iOS app. It reads the words only (code blocks, link
targets and Markdown are left out), at most 8,000 characters a click, and
starts playing after the first short piece. A second click stops it.

- Id: `elevenlabs-read-aloud` · tag prefix `elevenlabs-read-aloud/`
- Needs: bb 0.51.0+, an ElevenLabs API key with **Text to Speech** access
- Costs: `eleven_multilingual_v2` 1 credit per character, `eleven_flash_v2_5` half

## Install

```sh
bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-read-aloud --tag-prefix elevenlabs-read-aloud/
```

## Setup

The steps after installing (key, checks) are in
[INSTALL.md](INSTALL.md). They are written for coding agents and read fine by
hand. The repository's [INSTALL.md](../../INSTALL.md) covers what is the same
for every plugin.

## Settings

| Key | Default | Meaning |
| --- | --- | --- |
| `apiKey` | empty | Secret. Empty: `ELEVENLABS_API_KEY` of the bb server. |
| `voiceId` | George | Premade voices every plan can use through the API. |
| `customVoiceId` | empty | Any other voice ID, used instead of `voiceId`. The free plan cannot use library voices or professional clones through the API. |
| `speed` | `1.0` | 0.7 to 1.2. |
| `model` | `eleven_multilingual_v2` | Also `eleven_flash_v2_5`, `eleven_v3`. |
| `hourlyCharacterLimit` | `20000` | Most characters sent in any hour; `0` for no limit. |
| `endpoint` | default | Default, EU data residency (plans that include it), or US API address. |

## Security

- The key is used only on the server. The frontend posts text to the plugin's
  route `/api/v1/plugins/elevenlabs-read-aloud/http/speak`, which bb serves
  only to signed-in users, and gets MP3 back.
- Spending is bounded: 2,500 characters a request, 2 requests at once, and
  `hourlyCharacterLimit` characters an hour.
- Requests go only to the listed ElevenLabs addresses, with a listed model;
  redirects are refused; a request times out after 60 s; the answer must be
  audio under 10 MB.
- Upstream error details are cut to 300 characters and never contain the key.
- Text goes to ElevenLabs and is not stored by the plugin.
