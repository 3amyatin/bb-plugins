# bb plugins

Plugins for [bb](https://getbb.app) that add ElevenLabs speech:

| Plugin | What it does |
| --- | --- |
| [`elevenlabs-scribe`](plugins/elevenlabs-scribe) | Voice input through ElevenLabs Scribe: an AI service for bb's `voice` task, strong on Russian, German and mixed-language speech. |
| [`elevenlabs-read-aloud`](plugins/elevenlabs-read-aloud) | **Read aloud** on assistant messages and on selected text, spoken by ElevenLabs text to speech. |

Both work in the browser and in the bb iOS app. They need bb 0.51.0 or later
(plugin SDK 0.6.216) and an ElevenLabs API key. They have no npm dependencies.

## Install

**With an agent** (Claude Code, Codex, or another coding agent that can run
the `bb` CLI), ask it:

> Install the ElevenLabs plugins for bb from
> https://github.com/3amyatin/bb-plugins, following its INSTALL.md.

[INSTALL.md](INSTALL.md) walks the agent through installing, switching voice
input to Scribe, and checking the result. The agent never sees your API key:
you paste it into bb's settings yourself.

**By hand:** install from release tags; bb offers updates within the range
(`bb plugin outdated`, `bb plugin update <id>`) but never applies them by
itself:

```sh
bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-scribe
bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-read-aloud
```

Then use Scribe for voice input:

```sh
bb settings ai-services set voice scribe --plugin elevenlabs-scribe
```

or pick it in Settings → AI services. A plugin's settings are under
Settings → Installed plugins, or `bb plugin config <id>`.

## API key

Create a key at <https://elevenlabs.io/app/developers/api-keys> and give it
only what the plugins use: **Speech to Text** for Scribe, **Text to Speech**
for Read Aloud, nothing else. Then either

- enter it in the plugin's **API key** setting. bb keeps secret settings out
  of the browser and out of `bb plugin config` output; or
- set `ELEVENLABS_API_KEY` in the environment of the bb server. Agent
  sessions that run as the same user can read that variable, so prefer the
  setting on a shared machine.

Give the key a credit limit in the ElevenLabs dashboard as well.

## Settings

**ElevenLabs Scribe**: `model` (`scribe_v3`, `scribe_v2`), `language` (empty:
detect each recording; or an ISO 639 code), `keyterms` (names Scribe should
spell right, one per line; each recording then costs 20% more), `noVerbatim`
(leave out filler words; on), `endpoint` (default, EU data residency, US).

**ElevenLabs Read Aloud**: `voiceId` (premade voices every plan can use
through the API; default George), `customVoiceId` (any other voice, such as
one you designed; the free plan cannot use library voices or professional
clones through the API), `speed` (0.7× to 1.2×), `model`
(`eleven_multilingual_v2`, `eleven_flash_v2_5`, `eleven_v3`),
`hourlyCharacterLimit` (default 20,000; 0 for none), `endpoint`.

Setting descriptions name the ElevenLabs pages they need, and each plugin's
settings page ends with a **Links** section of the same pages.

## Security

What the plugins do to stay safe on a shared bb server:

- **The key stays on the server.** The browser never receives it; Read
  Aloud's frontend posts text to the plugin's own route
  (`/api/v1/plugins/elevenlabs-read-aloud/http/speak`), which bb serves only
  to signed-in users, and gets MP3 back. Error messages never repeat the key
  or the request.
- **Fixed destinations.** Requests go only to the ElevenLabs API addresses
  listed in the code; a setting with any other address or model is replaced
  by the default. Redirects are refused.
- **Bounded spending.** Read Aloud takes at most 2,500 characters a request,
  runs at most 2 requests at once and, by default, at most 20,000 characters
  an hour (`hourlyCharacterLimit`). Scribe refuses recordings over 50 MB.
- **Bounded waiting and replies.** Requests to ElevenLabs time out (60 s for
  speech, 120 s for transcription); speech replies must be audio and under
  10 MB; upstream error details are cut to 300 characters.
- **Nothing extra.** No npm dependencies, no telemetry, no storage of text or
  audio: each request goes to ElevenLabs and the answer goes back.

Anyone who can use your bb can spend the key's credits within those limits.
Text you have read aloud and recordings you dictate are sent to ElevenLabs;
see their privacy terms, and pick the EU address if your plan includes data
residency. Report a vulnerability as described in [SECURITY.md](SECURITY.md).

## Development

```sh
node --test plugins/*/*.test.ts   # Node 22.18 or later
bb plugin install path:$PWD --plugin elevenlabs-read-aloud   # try a local copy
```

bb builds each plugin's server (`server.ts`) and frontend (`app.tsx`) itself;
`@get-bb/plugin-sdk` and React come from the host, so the plugins import only
types and the SDK's runtime slots.

## License

[MIT](LICENSE)
