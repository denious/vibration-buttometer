# Working in this repository

[README.md](README.md) is the front door: what the app is, how it works, how to build it. This page names the rules for working here with Claude Code.

| # | Rule | Held by |
|---|---|---|
| 1 | The app records, asks, sends and draws. It never reads a drive: what comes back from the server is drawn as it came | [docs/architecture.md](docs/architecture.md#the-modules) |
| 2 | This repository stands alone: it builds, runs and passes its tests from a fresh clone, and takes nothing from outside it | `npm run alone` |
| 3 | Nothing about how the server reads or stores a drive is written here, and no path on somebody's own machine. Commits carry GitHub's no-reply address. Publishing can't be undone | policy; `npm run alone` for the paths |
| 4 | The recording format and the server's calls are contracts: old recordings are read for good, and old apps stay on phones for years. Parts are only added; anything else is a new version | [docs/recording-format.md](docs/recording-format.md), [docs/server-calls.md](docs/server-calls.md); the tests read `fixtures/` |
| 5 | What is sent is named: a note goes with a drive only when it is listed in the recorder's `Payload.kt`. Never a position, a date or a time of day, the vehicle's name, or an ID for the phone, the install or the person | `PayloadTest.kt` |
| 6 | Recordings stay out of the repository | `.gitignore` |
| 7 | The design is the spec. A screen shows only what the design draws, errors among it; a need it doesn't draw waits for a design round, never improvised. Logic with no pixels is exempt. Every color, type size, weight, spacing and radius is a token of the design system, `design/tokens.css` | [docs/architecture.md](docs/architecture.md#the-design-loop), [docs/design/system.md](docs/design/system.md); `npm run design` |
| 8 | American English spelling, in code, on screen and in the docs | policy |
| 9 | Nothing is committed or pushed unless the person working says so | policy |
| 10 | Nothing in the app is secret, and nothing may count on its code being hard to read. No key, token or password goes in the app, its build or this repository; what has to stay private stays on the server | [docs/architecture.md](docs/architecture.md#nothing-in-the-app-is-secret) |

## Commands

| Command | Does |
|---|---|
| `npm run verify` | The gate before a push, once for the code as it stands; where only pages changed, `npm run alone` is enough. In it: `alone`, the type check, the licenses' and the design system's checks, the TypeScript and Kotlin tests. GitHub runs it again on every push (`.github/workflows/checks.yml`) |
| `npm run dev` | The app's screens in the desktop browser, with the recorder's stand-in and an example answer |
| `npm run design` | The design system's check, with its score: the app's styles against `design/tokens.css` and `app/drift.json`. Its other ways (`--tokens`, `--allowed`, `--save`, `--json`) are on the system page |
| `npm run alone` | That nothing here comes from outside: no import that leaves the folder, no package that isn't here or on npm, no link to a page that isn't here, no path on somebody's own machine |
| `npm run notices` | The licenses list, `app/src/notices.json`, written from what ships, with `app/android/app/gradle.lockfile` that it is made from; again after any change to the libraries. `-- --check` only compares, with no Gradle and no network ([why](docs/architecture.md#the-version)) |
| `npm test` | The TypeScript tests (Vitest), the scripts' own among them |
| `npm run test:android` | The recorder's Kotlin tests, through Gradle. With `UPDATE_FIXTURES=1` they write `fixtures/recording-v1.csv` afresh, after a deliberate change to the format |
| `npm run apk` | The debug APK, `com.ouspenski.buttometer.debug`, in `app/android/app/build/outputs/apk/debug/`. `VITE_SERVER` in the environment is the server's address it calls |
| `npm run release` | The app bundle for testers or a store, unsigned, calling `VITE_SERVER`: only from its version's [tag](docs/architecture.md#the-version), with nothing changed beside it, after the gate. It prints how to sign it. `-- --try` makes one to try on a phone, from anything, for nobody else |
| `npm run phone -- <command>` | The debug app on a phone over USB: `ready`, `install` (keeps its recordings), `open`, `screen`, `tap <text>`, `type <text>`, `pull` (every recording, into the folder `BUTTOMETER_RECORDINGS` names or `recordings/pixel/`), `memory` (against Google Play's thresholds), `log`, `eval <js>`. Each, with its options, is in the first lines of `scripts/phone.mjs` |
