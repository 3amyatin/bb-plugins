# Agent instructions

- **To install these plugins into a user's bb, follow [INSTALL.md](INSTALL.md).**
  Never handle the user's ElevenLabs API key; they enter it in bb's settings.
- The plugins live in `plugins/<id>/`, indexed by `.bb/plugins.json`. Each is
  a bb plugin with `server.ts` (and `app.tsx` for its frontend); they import
  only types and the SDK's host-provided runtime, and have no npm
  dependencies. Keep it that way.
- Tests: `node --test plugins/*/*.test.ts` (Node 22.18 or later). Run them
  before every commit; add a test with every change.
- Keep the guarantees listed under **Security** in README.md: fixed API
  addresses and models, no redirects, timeouts, size and type checks,
  spending limits, no key in messages or logs. A change that weakens one
  needs the owner's agreement.
- Release: bump `version` in the changed plugin's `package.json`, tag
  `vX.Y.Z` on `main` and write release notes. Users install with the range
  `^0.1.0`; a breaking change needs a new major (or minor, below 1.0) and new
  install lines in README.md and INSTALL.md.
