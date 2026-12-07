# Installing these plugins (instructions for coding agents)

You are an agent (Claude Code, Codex, or similar) asked to install the
ElevenLabs plugins from this repository into a user's bb. Follow these steps
in order. Each step says how to check it worked; stop and tell the user if a
check fails.

## Rules

- **Never ask for, read, print, or store the ElevenLabs API key.** The user
  enters it in bb's settings themselves (step 4). Do not put it in a command,
  a file, an environment variable, or a message.
- Install from **release tags** with the version range `@^0.1.0` below, never
  from `main`. bb then offers updates within that range but never applies
  them by itself.
- Install only the plugins the user asked for. If they did not say, ask:
  voice input (`elevenlabs-scribe`), reading replies aloud
  (`elevenlabs-read-aloud`), or both.
- Ask before replacing a plugin with the same id that is already installed
  from another source.

## 1. Find the bb CLI and server

```sh
bb --version
bb plugin list
```

`bb` must answer and be 0.51.0 or later. Inside a bb thread `bb` is already
on PATH and talks to that server. Elsewhere, the user may need to install the
CLI (bb: Settings → General → Command line → Install) or set `BB_SERVER_URL`.
If `bb plugin list` already shows `elevenlabs-scribe` or
`elevenlabs-read-aloud`, note their source (`bb plugin source <id>`) and ask
before going on.

## 2. Install

```sh
bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-scribe --yes
bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin elevenlabs-read-aloud --yes
```

Check: `bb plugin list` shows each installed plugin as running, or as waiting
for configuration (no key yet). If an install fails, show the user the error
and `bb plugin logs <id>`.

## 3. Turn on Scribe for voice input (only if Scribe was installed)

```sh
bb settings ai-services set voice scribe --plugin elevenlabs-scribe
bb settings ai-services show --json
```

Check: the `voice` selection names plugin `elevenlabs-scribe`, service
`scribe`.

## 4. Ask the user for the key

Tell the user, in your own words:

1. Create an API key at <https://elevenlabs.io/app/developers/api-keys>.
   Allow only **Speech to Text** (for Scribe) and **Text to Speech** (for
   Read Aloud). Setting a credit limit on the key is a good idea.
2. In bb, open Settings → Installed plugins → **ElevenLabs Scribe** (and
   **ElevenLabs Read Aloud**) and paste the key into **API key**.

Wait until they say it is done. bb keeps the key on the server and does not
show it to you.

## 5. Check

```sh
bb plugin list
bb plugin logs elevenlabs-scribe
bb plugin logs elevenlabs-read-aloud
```

Check: both are running and their logs show no key errors. Then ask the user
to try it: the microphone button in the composer (Scribe), and **Read aloud**
in the menu of an assistant message (Read Aloud). If ElevenLabs refuses the
key (401), the key lacks the permission named in the error.

## Optional settings

Change them with `bb plugin config <id> set <key> <value>` or in the settings
page; `bb plugin config <id>` lists them. Useful ones:

- `elevenlabs-scribe`: `language` (`ru`, `de`, ...; empty detects),
  `keyterms` (names to spell right, one per line; costs 20% more).
- `elevenlabs-read-aloud`: `voiceId`, `customVoiceId`, `speed`, `model`,
  `hourlyCharacterLimit` (default 20000, 0 for none).
- Both: `endpoint` for EU data residency, if the user's ElevenLabs plan has
  it.

## Updating and removing

```sh
bb plugin outdated
bb plugin update <id> --yes
```

Tell the user what the new release changes before updating (release notes at
<https://github.com/3amyatin/bb-plugins/releases>). Updates keep settings and
the key. `bb plugin remove <id>` uninstalls a plugin and deletes its settings,
including the key; ask before running it.
