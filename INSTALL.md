# Installing plugins from this repository (instructions for coding agents)

You are an agent (Claude Code, Codex, or similar) asked to install one or
more plugins from this repository into a user's bb. This file has the rules
and steps that are the same for every plugin. Each plugin's own steps (keys,
services to switch on, how to check it) are in `plugins/<id>/INSTALL.md`;
the plugins and their ids are listed in [README.md](README.md#plugins) and in
[`.bb/plugins.json`](.bb/plugins.json).

Do the steps in order. Each one says how to check it worked; stop and tell
the user if a check fails.

## Rules

- **Never ask for, read, print or store a secret** (API keys, tokens). The
  user enters secrets in bb's settings themselves. Do not put one in a
  command, a file, an environment variable or a message.
- Install only the plugins the user asked for. If the ask is vague ("the
  voice plugins"), show the matching rows of the catalog and ask.
- Install from **release tags** with the plugin's version range and tag
  prefix, never from `main`: bb then offers updates within that range but
  never applies them by itself.
- Ask before replacing a plugin with the same id that is installed from
  another source.

## 1. Find the bb CLI and server

```sh
bb --version
bb plugin list
```

`bb` must answer and be at least the version the plugin's README names.
Inside a bb thread `bb` is already on PATH and talks to that server.
Elsewhere, the user may need to install the CLI (bb: Settings → General →
Command line → Install) or set `BB_SERVER_URL`. If `bb plugin list` already
shows the plugin, note its source (`bb plugin source <id>`) and ask before
going on.

## 2. Install

Every plugin installs the same way; `<id>` is the plugin's id and `<range>`
the range in its INSTALL.md (for example `^0.1.0`):

```sh
bb plugin install git:github.com/3amyatin/bb-plugins@<range> --plugin <id> --tag-prefix <id>/ --yes
```

Check: `bb plugin list` shows the plugin running, or waiting for
configuration (no key yet). If it fails, show the user the error and
`bb plugin logs <id>`.

## 3 and 4. The plugin's own steps

Follow `plugins/<id>/INSTALL.md`: turning on services the plugin provides,
and asking the user for a key. Wait for the user where it says so.

## 5. Check

```sh
bb plugin list
bb plugin logs <id>
```

Check: the plugin runs and its log shows no errors. Then ask the user to try
it the way the plugin's INSTALL.md describes.

## Settings

`bb plugin config <id>` lists a plugin's settings and
`bb plugin config <id> set <key> <value>` changes one; the user can also use
Settings → Installed plugins. Each plugin's README explains its settings.

## Updating and removing

```sh
bb plugin outdated
bb plugin update <id> --yes
```

Tell the user what the new release changes before updating (release notes at
<https://github.com/3amyatin/bb-plugins/releases>, tagged `<id>/vX.Y.Z`).
Updates keep settings and secrets. `bb plugin remove <id>` uninstalls a
plugin and deletes its settings, including secrets: ask before running it.
