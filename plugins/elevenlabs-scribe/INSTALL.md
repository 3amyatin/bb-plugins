# Installing ElevenLabs Scribe (steps for coding agents)

Follow the repository's [INSTALL.md](../../INSTALL.md) first: its rules and
steps 1, 2 and 5 apply to every plugin. This file holds the steps only this
plugin needs.

- Id: `elevenlabs-scribe`
- Install:
  ```sh
  bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-scribe --tag-prefix elevenlabs-scribe/ --yes
  ```

## 3. Turn on Scribe for voice input

```sh
bb settings ai-services set voice scribe --plugin elevenlabs-scribe
bb settings ai-services show --json
```

Check: the `voice` selection names plugin `elevenlabs-scribe`, service
`scribe`. Tell the user if this replaces another voice service.

Ask the user whether another voice service should take over when the
ElevenLabs credits run out or ElevenLabs is down. If yes, set voice to
automatic instead (`bb settings ai-services set voice automatic`) and tell
them the order: bb cloud first if it is on, then plugins by id (see
[README.md](README.md#fallback-to-another-voice-service)).

## 4. Ask the user for the key

Never ask for, read or store the key. Tell the user, in your own words:

1. Create an API key at <https://elevenlabs.io/app/developers/api-keys> and
   allow only **Speech to Text** (add **Text to Speech** if they also use
   ElevenLabs Read Aloud: one key can serve both). A credit limit on the key
   is a good idea.
2. In bb, open Settings → Installed plugins → **ElevenLabs Scribe** and paste
   the key into **API key**.

Wait until they say it is done.

## Check

The user taps the microphone in the composer, speaks, and gets text. A 401 in
`bb plugin logs elevenlabs-scribe` means the key lacks Speech to Text.

## Optional settings

`language` (`ru`, `de`, ...; empty detects), `keyterms` (names to spell
right, one per line; costs 20% more), `model`, `noVerbatim`, `endpoint` (EU
data residency if the plan has it). See [README.md](README.md#settings).
