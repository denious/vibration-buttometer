# How it is built

The modules and what each never does, the stack they are written in, the loop the screens are designed in, and how it is tested. Android ships first and the iPhone follows on the same code: only the recorder is written per platform.

## The modules

As few as there are separate jobs. Dependencies point inward: the app uses the recorder and the format, and the format uses nothing.

| Module | Job | Never does | Written in | Tested by |
|---|---|---|---|---|
| `format`: the contracts | The recording format's reader, the vehicle's profile, a drive's result and the server's calls | No sensor, screen, file or network call | TypeScript | The recorder's own example, and the example answers |
| `recorder`: collection | Samples at the phone's top rate with GPS speed beside them; keeps going with the screen off; writes the recording format; reports rate, GPS and gaps to the check screen | No math beyond counting samples, and no screens | Kotlin on Android; Swift on iPhone later; one TypeScript interface over both | Its Kotlin tests, its example read back by the format's reader, and the check screen's numbers on real drives |
| `app`: the shell | The questions, the phone's placement, the road test's guide, the result screens; keeps vehicles, recordings and results on the phone; sends each drive and fetches its answer | Never reads a drive, and never touches the samples while recording | TypeScript and React, as web screens inside the native app | Its logic in Node; each screen state against its design board in the browser; whole road tests on a phone |

The recorder writes the file itself, in native code, as the samples arrive. The screens only start it, stop it and read its status, so a slow or sleeping screen never costs a sample. The files are in the storage only the app can reach, out of backups, and nothing in the app opens, copies or exports one.

## Nothing in the app is secret

An app on a phone can be unzipped and read by anyone who has it. Its code is as open as this repository whether or not the repository is public, so nothing here is called secure because it is hard to see. The design starts from that:

| Rule | Here |
|---|---|
| No secret is in the app, its build or this repository | No key, token or password. The server's address and [its calls](server-calls.md) are written down. A key built into the app could be read out of it, and would only look like protection |
| What has to stay private never reaches the phone | How a drive is read stays on the server. The phone gets the answer, and all that its charts draw can be read by whoever holds the phone |
| The app's checks help its owner, and guard nothing | A refused answer on a form saves a wasted drive. The server takes nothing on the app's word: it checks each call as if anybody had written it, since anybody can |
| What an answer is reached by is random, not hidden | A drive's ID is 128 random bits, made for that drive alone. Knowing it is the only way to its answer |
| What the phone keeps is guarded by the device | Recordings and results are in the storage only the app can reach, out of backups. On a rooted phone their owner can read them, and they are the owner's own |

## A drive, from Stop to its answer

The screens know one thing, the reader (`app/src/reader.ts`): give it a recording, and an answer comes of it, or a reason it hasn't yet. Behind it sits one interface, `Server` (`app/src/server.ts`), which the network, the browser's stand-in and a test's fake all fit.

| Step | What happens | If the app is closed there |
|---|---|---|
| To send | The drive is written down as to be sent, under the ID its file already carries | The next open sends it |
| Sent | Its notes are cut to what is named (`app/src/sending.ts`), it is compressed and sent, and it is marked sent | A send cut off starts over, under the same ID, and counts once |
| Being read | The app asks, and the server holds the request until there is an answer: three times for the drive on screen | The next open asks |
| In | The answer is kept on the phone, and its row opens it at once from then on. For a drive that isn't kept, the server is told to delete it | The server is told at the next open |

On every open, on coming back to the front, once there is a signal again, and every 30 s in front while a drive is on its way, the app sends what hasn't gone and asks once about what has. No signal, a server that isn't taking drives, and an answer that takes long are waits and never failures. What the phone remembers of each drive is in `app/src/drives.ts`; what the screens say of it is in `app/src/way.ts`.

## When something fails

Every failure is drawn by the design, with its words, its place and its way out, and has a name in the code. None shows a raw error, and none is silent: the real error goes to the console.

| Kind | Where its words are |
|---|---|
| Start refused, a recording deleted or gone | The recorder's own sentences, let through by their codes (`app/src/faults.ts`) |
| A vehicle's answer refused | `app/src/vehicles.ts` |
| A recording that ended early | `app/src/screen.ts` |
| A drive not sent, or not read | `app/src/way.ts` |
| Anything else: a Start, a Stop, the list, a Save, a link, a screen that fails to draw, a device too old | `app/src/errors.ts`, the same list as the design's `ERRORS`, held to it by a test |

Where the owner can't fix it, Report it opens the device's mail app with the failure's name and the app's version, and nothing else. The device's web view has to be as new as `app/capacitor.config.ts` says, which the build aims at too; an older one gets `app/public/too-old.html`, plain enough to draw there.

## The stack

| Need | Pick | Why |
|---|---|---|
| The app and its screens | Capacitor, with React, TypeScript and Vite | The design arrives as HTML and CSS boards, and these screens are HTML and CSS, so a board becomes a screen without a translation step |
| Native code | Capacitor plugins: Kotlin on Android, Swift on iPhone later | Only the recorder needs it: the sensors at full rate, GPS, and staying alive with the screen off (an Android foreground service; background location on iPhone) |
| Tests | Vitest, and JUnit for the recorder | |
| Android builds | The Android SDK and Gradle, run on a phone over USB | All of it local |

## The version

The app has one version, `app/package.json`'s, written `0.MINOR.PATCH` until the first store release. The Android build reads it there: `versionName` is the version, with `-debug` on a debug build, and `versionCode` is MAJOR×10000 + MINOR×100 + PATCH, so each version installs over the one before. The minor goes up when a build with something new goes on a phone or to testers, the patch for a fix to one. Every recording's `app` note carries the `versionName`, so each drive says which build made it. The internal packages keep their own numbers.

A build that goes to testers or to a store is made from a commit that is already here, with nothing changed beside it, and that commit is tagged with the version, as `v1.0.0`. `npm run release` makes such a build and refuses any other; it is signed by hand afterwards, so the key and its password are never the build's. Anyone can open the code a version was made from and compare it with the app on their phone.

## The design loop

The design is HTML and CSS in the repo: one folder a round, `design/package-v<N>/`, and the newest is the spec the screens are built to. A screen draws only what the design draws; a need it doesn't draw is an entry on the [design blockers](design-blockers.md) page, never improvised in the code. Logic with no pixels is exempt, and looks come second to the data: a round never holds up the recorder.

| Step | What happens |
|---|---|
| Entries | The builder writes each need as an entry on the blockers page, with its rule decided by the maintainer: what the app does, what the design draws today, what the code does meanwhile, what is needed in every state |
| Design | The builder starts a design session itself, a fresh one sharing the checkout. It copies the newest folder to the next version, draws the answers there with every state and way out, checks its own rendering by page text, and hands over ([design/rounds.md](design/rounds.md)) |
| Logic | While the round is drawn, the builder builds what the entries decide with no pixels |
| Build | The builder checks the round against its answers, builds each screen from its file, and puts every state beside its option in the desktop browser |
| QA | The app runs in the desktop browser with the stand-in recorder, then on the phone |
| Close | The round and its build land together, on the maintainer's word, and the round before it leaves the repository. What the build or the QA finds goes back to the design session as a point release (v1.1) |

The design session draws and the builder builds, never the same session: a design drawn to match the code its session is about to write isn't a design. The rounds are files here, rather than a hosted design canvas, so that each is reviewed with its build and checked by its text, where a canvas is drawn from one account and checked only by screenshots. Design rounds have their own versions (v1, then v1.1 for a point release).

## How it is tested

| Layer | What | When |
|---|---|---|
| The contracts | The recorder's example read by the format's reader; every example answer read by the app and drawn; answers from a newer server, with parts this app doesn't know | Every change |
| The trip | The reader against a fake server: closed mid-send, closed mid-wait, no signal, a server that isn't taking drives, a drive the server lost, one it won't take, one that isn't kept, one whose recording can't be opened | Every change |
| The words of a failure | The app's list against the newest design's | Every change |
| The ways through the app | The app drawn on a device that isn't there, and every control on every screen pressed, with the phone's Back, on a new phone and on every kind of bad day: nothing dead, no dead end, nothing out of reach, and each one leading where [the map](navigation.md) says | Every change |
| The screens | Each state beside its option of the design, in the browser (`/check.html`), and the design system's check | Every change to a screen |
| All of the above that runs without a person | `npm run verify`, on the PC before a push that changes more than pages, and on GitHub after every push, from a clean copy. GitHub runs it free for a public repository, and `main` there can't be rewritten or deleted | Every push |
| The phone | The debug app over USB (`npm run phone`), then real drives | Each version |
