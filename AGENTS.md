# Agent instructions

This repository is a collection of bb plugins, one per folder under
`plugins/<id>/`, indexed by `.bb/plugins.json`.

- **To install plugins into a user's bb, follow [INSTALL.md](INSTALL.md)**,
  then the plugin's `plugins/<id>/INSTALL.md`. Never handle the user's
  secrets; they enter them in bb's settings.
- Each plugin is a bb plugin with `server.ts` (and `app.tsx` for a
  frontend). Plugins import only types and the SDK's host-provided runtime,
  and have no npm dependencies. Keep it that way.
- Plugins do not import from each other. Copy a small helper rather than
  share it, so each plugin can be released on its own.
- Tests: `node --test plugins/*/*.test.ts` (Node 22.18 or later). Run them
  before every commit; add a test with every change.
- Keep the baseline under **Security** in README.md and the guarantees in
  each plugin's README. A change that weakens one needs the owner's
  agreement.

## Adding a plugin

1. `plugins/<id>/` with `package.json` (name, `version` 0.1.0, license MIT,
   `repository.directory`), `server.ts`, `app.tsx` if it has a frontend,
   and `*.test.ts`.
2. An entry in `.bb/plugins.json`.
3. `plugins/<id>/README.md`: what it does, requirements, install line,
   settings, security (what it sends where, its limits).
4. `plugins/<id>/INSTALL.md`: the agent steps only this plugin needs (keys
   and their minimum permissions, services to switch on, how the user checks
   it), in the shape of the existing ones.
5. A row in the catalog table in README.md.
6. Meets the security baseline, with tests for its limits.

## Releasing

Plugins are released one by one:

1. Bump `version` in `plugins/<id>/package.json` and merge to `main`.
2. Tag `<id>/vX.Y.Z` on `main` and write release notes.

Users install with `@^X.Y.Z --tag-prefix <id>/`; a breaking change needs a
new major (or minor, below 1.0) and a new install line in the plugin's
README.md and INSTALL.md.
