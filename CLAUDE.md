# Working in this repository

[README.md](README.md) is the front door: what the app is, how it works, how to build it. This page names the rules for working here with Claude Code.

| # | Rule | Held by |
|---|---|---|
| 1 | The app records, asks, sends and draws. It never reads a drive: what comes back from the server is drawn as it came | [docs/architecture.md](docs/architecture.md#the-modules) |
| 2 | This repository stands alone: it builds, runs and passes its tests from a fresh clone, and takes nothing from outside it | `npm run alone` |
| 3 | Nothing about how the server reads or stores a drive is written here, and no path on somebody's own machine. Commits carry GitHub's no-reply address. Publishing can't be undone | policy; `npm run alone` for the paths |
| 4 | The recording format and the server's calls are contracts: old recordings are read for good, and old apps stay on phones for years. Parts are only added; anything else is a new version | [docs/recording-format.md](docs/recording-format.md), [docs/server-calls.md](docs/server-calls.md); the tests read `fixtures/` |
| 5 | What is sent is named: a note goes with a drive only when it is listed in `app/src/sending.ts`. Never a position, a date or a time of day, the vehicle's name, or an ID for the phone, the install or the person | `app/src/sending.test.ts` |
| 6 | Recordings stay out of the repository | `.gitignore` |
| 7 | The design is the spec: the newest `design/package-v<N>/`. A screen shows only what the design draws, errors among it; a need it doesn't draw is an entry on the [design blockers](docs/design-blockers.md) page, never improvised. Logic with no pixels is exempt. Every color, type size, weight, spacing and radius is a token of that folder's `tokens.css` | [docs/design/rounds.md](docs/design/rounds.md), [docs/design/system.md](docs/design/system.md); `npm run design` |
| 8 | American English spelling, in code, on screen and in the docs | policy |
| 9 | Nothing is committed or pushed unless the person working says so | policy |
| 10 | Nothing in the app is secret, and nothing may count on its code being hard to read. No key, token or password goes in the app, its build or this repository; what has to stay private stays on the server | [docs/architecture.md](docs/architecture.md#nothing-in-the-app-is-secret) |

## Commands

| Command | Does |
|---|---|
| `npm run verify` | The gate before a push, once for the code as it stands; where only pages changed, `npm run alone` is enough. In it: that the repository stands alone, the type check, the design system's check, then the TypeScript and Kotlin tests. GitHub runs it again on every push (`.github/workflows/checks.yml`) |
| `npm run dev` | The app's screens in the desktop browser, with the recorder's stand-in and an example answer; `/check.html` draws each option of the newest design round with them, to check beside the round's pages |
| `npm run design` | The design system's check, with its score: the newest round's Phone against its `drift.json`, and the app's styles against `app/drift.json`. Its other ways (`--allowed`, `--save`, `--json`) are on the system page |
| `npm run alone` | That nothing here comes from outside: no import that leaves the folder, no package that isn't here or on npm, no link to a page that isn't here, no path on somebody's own machine |
| `npm test` | The TypeScript tests (Vitest) |
| `npm run test:android` | The recorder's Kotlin tests, through Gradle. With `UPDATE_FIXTURES=1` they write `fixtures/recording-v1.csv` afresh, after a deliberate change to the format |
| `npm run apk` | The debug APK, `com.ouspenski.buttometer.debug`, in `app/android/app/build/outputs/apk/debug/`. `VITE_SERVER` in the environment is the server's address it calls |
| `npm run release` | The app bundle for testers or a store, unsigned, calling `VITE_SERVER`: only from a commit that is on GitHub with nothing changed beside it, after the gate. It prints how to sign it and tag the commit. `-- --try` makes one to try on a phone, from anything, for nobody else |
| `npm run phone -- <command>` | The debug app on a phone over USB: `install` (keeps its recordings), `open`, `screen` (the app's text), `tap <text>` (scrolled into view; `#id` a field by its element id, `--last` the last match), `type <text>` (into the field in focus, `--clear` first), `pull` (every recording into `recordings/pixel/` under the folder it is run from), `log`, `eval <js>` (run in the app's page, such as a recorder call) |
