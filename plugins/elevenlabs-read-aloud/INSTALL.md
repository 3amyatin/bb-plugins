# Installing ElevenLabs Read Aloud (steps for coding agents)

Follow the repository's [INSTALL.md](../../INSTALL.md) first: its rules and
steps 1, 2 and 5 apply to every plugin. This file holds the steps only this
plugin needs.

- Id: `elevenlabs-read-aloud`
- Install:
  ```sh
  bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-read-aloud --tag-prefix elevenlabs-read-aloud/ --yes
  ```

## 3. Nothing to switch on

The **Read aloud** action appears on assistant messages once the plugin runs.

## 4. Ask the user for the key

Never ask for, read or store the key. Tell the user, in your own words:

1. Create an API key at <https://elevenlabs.io/app/developers/api-keys> and
   allow only **Text to Speech** (add **Speech to Text** if they also use
   ElevenLabs Scribe: one key can serve both). A credit limit on the key is a
   good idea.
2. In bb, open Settings → Installed plugins → **ElevenLabs Read Aloud** and
   paste the key into **API key**. A voice and speed can be picked there too.

Wait until they say it is done.

## Check

The user opens the menu of an assistant message, picks **Read aloud**, and
hears it. A 401 in `bb plugin logs elevenlabs-read-aloud` means the key lacks
Text to Speech.

## Optional settings

`voiceId`, `customVoiceId`, `speed`, `model`, `hourlyCharacterLimit` (default
20000, 0 for none), `endpoint`. See [README.md](README.md#settings).
