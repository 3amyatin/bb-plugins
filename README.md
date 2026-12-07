# bb plugins

A collection of plugins for [bb](https://getbb.app), built to be safe on a
shared bb server and easy to install with a coding agent.

## Plugins

| Plugin | What it does | Needs |
| --- | --- | --- |
| [`elevenlabs-scribe`](plugins/elevenlabs-scribe) | Voice input through ElevenLabs Scribe, strong on Russian, German and mixed-language speech. | bb 0.51.0, ElevenLabs key |
| [`elevenlabs-read-aloud`](plugins/elevenlabs-read-aloud) | **Read aloud** on assistant messages and selected text, with ElevenLabs text to speech. | bb 0.51.0, ElevenLabs key |

Each plugin's folder has a README (what it does, settings, security) and an
INSTALL.md (its setup steps). Plugins are versioned and released one by one.

## Install

**With an agent** (Claude Code, Codex, or another agent that can run the
`bb` CLI), ask it, for example:

> Install the elevenlabs-scribe plugin for bb from
> https://github.com/3amyatin/bb-plugins, following its INSTALL.md.

[INSTALL.md](INSTALL.md) has the steps shared by every plugin and points the
agent to the plugin's own ones. The agent never sees your API keys: you paste
them into bb's settings yourself.

**By hand:** install a plugin from its release tags:

```sh
bb plugin install git:github.com/3amyatin/bb-plugins@^0.1.0 --plugin <id> --tag-prefix <id>/
```

then follow `plugins/<id>/INSTALL.md`. bb offers updates within the range
(`bb plugin outdated`, `bb plugin update <id>`) and never applies them by
itself. A plugin's settings are under Settings → Installed plugins, or
`bb plugin config <id>`.

## Security

Every plugin here keeps to this baseline; its README lists what it adds.

- **Secrets stay on the server.** Keys live in secret settings, which bb
  keeps out of the browser and out of `bb plugin config` output. Messages and
  logs never repeat a key.
- **Fixed destinations.** A plugin calls only the API addresses written in
  its code; a setting with any other address or model falls back to the
  default. Redirects are refused.
- **Bounded cost and waiting.** Paid calls have limits on size, concurrency
  or volume; requests time out; replies are checked for type and size;
  upstream error details are cut short.
- **Nothing extra.** No npm dependencies, no telemetry, no storage of user
  content beyond what the plugin's README says.

Anyone who can use your bb can use the plugins, and spend their keys' credits
within those limits. Report a vulnerability as described in
[SECURITY.md](SECURITY.md).

## Development

```sh
node --test plugins/*/*.test.ts   # Node 22.18 or later
bb plugin install path:$PWD --plugin <id>   # try a local copy
```

bb builds each plugin's server (`server.ts`) and frontend (`app.tsx`) itself;
`@get-bb/plugin-sdk` and React come from the host. To add a plugin, see
[AGENTS.md](AGENTS.md#adding-a-plugin).

## License

[MIT](LICENSE)
