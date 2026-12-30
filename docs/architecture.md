# How it is built

The modules and what each never does, the stack they are written in, the loop the screens are designed in, and how it is tested. Android ships first and the iPhone follows on the same code: only the recorder is written per platform.

## The modules

As few as there are separate jobs. Dependencies point inward: the app uses the recorder and the format, and the format uses nothing.

| Module | Job | Never does | Written in | Tested by |
|---|---|---|---|---|
| `format`: the contracts | The recording format's reader, the vehicle's profile with the parts it can have and its tire sizes, a drive's result and the server's calls | No sensor, screen, file or network call | TypeScript | The recorder's own example, and the example answers |
| `recorder`: collection | Samples at the phone's top rate with GPS speed beside them; keeps going with the screen off; writes the recording format; reports rate, GPS and gaps to the check screen; sends each drive, with the app open or closed; keeps the recordings and the results | No math beyond counting samples, and no screens | Kotlin on Android; Swift on iPhone later; one TypeScript interface over both | Its Kotlin tests, its example read back by the format's reader, and the check screen's numbers on real drives |
| `app`: the shell | The first screens, the vehicle's questions, the steps before a recording, the result screens; keeps the vehicles and the list of drives; fetches each drive's answer | Never reads a drive, and never touches a recording | TypeScript and React, as web screens inside the native app | Its logic in Node; each screen state against its design board in the browser; whole road tests on a phone |

The recorder writes the file itself, in native code, as the samples arrive. The screens only start it, stop it and read its status, so a slow or sleeping screen never costs a sample. The files are in the storage only the app can reach, out of backups. The recorder opens one to send it, and nothing in the app copies or exports one.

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

Two parts see to it. The recorder sends the drive and keeps its result, with the app open or closed (`Sending.kt`). The app's reader (`app/src/reader.ts`) follows how that goes, asks for the answer and hands it to the recorder to keep; the screens know the reader alone. What the reader asks goes through one interface, `Server` (`app/src/server.ts`), which the network, the browser's stand-in and a test's fake all fit.

| Step | What happens | If it is stopped there |
|---|---|---|
| Recorded | The recorder writes down that a recording has begun, and at its end, however it ended, that it is to be sent, under the ID its file already carries | One cut off by a crash or a shutdown is sent at the app's next start, as far as it got |
| Sent | Its notes are cut to what is named (`Payload.kt`), it is compressed and sent, and it is written down as sent | A send cut off starts over by itself, under the same ID, and counts once |
| Being read | The app asks, and the server holds the request until there is an answer: three times for the drive on screen | The next open asks |
| In | The recorder writes the result into a file of its own and reads it back, and only then deletes the recording. Its row opens the result at once from then on. For a drive that isn't kept, the server is told to delete it | The recorder finishes at the app's next start, and the server is told at the next open |

A development build keeps every recording, for trying a later way of reading on it, and a store build none whose result is in. The kind of build decides it, and no switch.

On every open, on coming back to the front, once there is a signal again, and every 30 s in front while a drive is on its way, the app asks once about what has been sent. No signal, a server that isn't taking drives, and an answer that takes long are waits and never failures. The recorder's own notes on each drive are in `SendingFiles.kt`, and the app's list in `app/src/drives.ts`; what the screens say of a drive is in `app/src/way.ts`.

### What the app remembers of a drive

| What | Where | Why there |
|---|---|---|
| The list: a small record a drive, with all its row shows and how far it has got | The web view's storage, read before the first frame (`app/src/drives.ts`) | The rows stand at once, and the app never says there are none before it knows. What the recorder says then corrects them |
| The result | A file of its own, which the recorder writes and reads | Once the recording is gone it is the only copy, and the web view's storage is small |

- **A row outlives its recording.** It goes when the drive is deleted, which is one act of the recorder's: the recording, the result and what is known of its sending.
- **Closed between two steps,** the list may be behind the recorder. The next open asks the recorder what it has sent, and whether it holds a result the list doesn't know of.
- **A result that can't be kept** changes nothing: its recording stays, the server isn't told, and it is asked for again at the next round.
- **An old result is drawn for good.** It can't be asked for again, so this app and every later one draw shape 5 and all after it as they are (`OLDEST_DRAWN` in `app/src/kept.ts`). One of a lower shape comes from an app that kept every recording, and its drive goes again while that is there.
- **An app before 0.12.0** kept the list in two places and the results in the web view's storage. They move over at the first open, and each result leaves the storage only once its file is there.

### Sending with the app closed

A drive is sent by a job the recorder asks Android for (`SendingJob.kt`), which starts once there is a network. The device can be locked by then, and the app swiped away. Sending shows no notification and needs no declaration in the store, which leaves the first of the ways there are:

| Way | What it takes |
|---|---|
| A job of `JobScheduler`'s, expedited where the version has that | One permission, `ACCESS_NETWORK_STATE`, to wait for a network |
| WorkManager | A library with a database and permissions of its own, over the same jobs. Before Android 12 its expedited work is a foreground service with a notification |
| A user-initiated data transfer job, made for long uploads | A notification for as long as it runs |
| A foreground service | A notification, and a declaration in the store of what it is for |

- **At once or in its turn.** An expedited job starts at once, on a locked device too. The system gives each app a share of them, and where that is used up a plain job goes instead, which may start later.
- **Stopped halfway.** The system may stop a job after some minutes, or when the network goes. It starts the job again by itself, and the drive goes again from its start.
- **One job for all.** It sends what waits, the newest first, and takes up a recording that ends meanwhile. Asking for a second one would stop the first.
- **After a restart of the device,** what still waits goes at the app's next open. A job that outlives a restart needs a permission to start with the device, and the answer is fetched at that open anyway.
- **In pieces.** A recording is cut, compressed and sent a piece at a time, so an hour's drive takes no more memory than a minute's.

What is decided about a drive is in plain Kotlin, with the network, the clock and the jobs handed to it, so that the tests need no phone. Only `SendingJob.kt` knows Android.

## When something fails

Every failure is drawn by the design, with its words, its place and its way out, and has a name in the code. None shows a raw error, and none is silent: the real error goes to the console.

| Kind | Where its words are |
|---|---|
| A recording that can't start, a Stop, the list, a Save, a link, a screen that fails to draw, a device too old | `app/src/errors.ts`, the design's `ERRORS` word for word. The recorder's codes pick the sentence (`app/src/faults.ts`), and its own words go to the log |
| Location refused, or only approximate | `app/src/opening.ts` |
| A vehicle's answer refused | `app/src/form.ts` |
| A drive not deleted, or gone already; a recording that ended early | `app/src/screen.ts` |
| A drive not sent, or not read | `app/src/way.ts` |

Where the owner can't fix it, Report it opens the device's mail app with the failure's name and the app's version, and nothing else. The device's web view has to be as new as `app/capacitor.config.ts` says, which the build aims at too; an older one gets `app/public/too-old.html`, plain enough to draw there.

## The stack

| Need | Pick | Why |
|---|---|---|
| The app and its screens | Capacitor, with React, TypeScript and Vite | The design arrives as HTML and CSS boards, and these screens are HTML and CSS, so a board becomes a screen without a translation step |
| Native code | Capacitor plugins: Kotlin on Android, Swift on iPhone later | Only the recorder needs it: the sensors at full rate, GPS, staying alive with the screen off (an Android foreground service; background location on iPhone), and sending with the app closed |
| Tests | Vitest, and JUnit for the recorder | |
| Android builds | The Android SDK and Gradle, run on a phone over USB | All of it local |

## The version

The app has one version, `app/package.json`'s, `MAJOR.MINOR.PATCH`, set before a build is made and never after, since the build and every recording carry it:

- **Major:** a major release. 1 is the first public one, so it stays 0 until then.
- **Minor:** something new in the app.
- **Patch:** a fix, or something put right.

The number says what changed, never where the build went. A version that has been tried on a phone goes to testers or a store as it is, under the same number. The store only asks that each upload is higher than the last, so it may skip some.

The Android build reads it there: `versionName` is the version, with `-debug` on a debug build, and `versionCode` is MAJOR×10000 + MINOR×100 + PATCH, so each version installs over the one before, and the minor and the patch stay under 100. Every recording's `app` note carries the `versionName`, so each drive says which build made it. The internal packages keep their own numbers.

Each version is tagged once it is on a phone, as `v1.0.0`, on the commit it was built from, so a number leads to one copy of the code and no other. A change after that takes the next number. A build that goes to testers or to a store is made from such a tag, with nothing changed beside it: `npm run release` makes it and refuses any other. It is signed by hand afterwards, so the key and its password are never the build's. Anyone can open the code a version was made from and compare it with the app on their phone.

A release ships the libraries written down in `app/android/app/gradle.lockfile`, at those versions, and stops where it would ship others. The licenses the app shows, from Settings, are in `app/src/notices.json`, made from that file and from what the web build holds, never by hand: after a library is added, removed or updated, `npm run notices` writes both again. A license or a copyright line it can't account for stops it, since somebody has to read that first.

A release also stops when it holds more than 10 MB of DEX, Android's compiled code. Over that, [Google Play asks for proof](https://support.google.com/googleplay/android-developer/answer/18852573) that the code is optimized, from 2027-02-15. The limit is in `scripts/dex.mjs`.

## The design loop

The screens are designed outside this repository, in rounds of HTML and CSS boards. A round reaches it only as the design system's tokens, `design/tokens.css` ([the design system](design/system.md)), and the screens built from its boards. A screen draws only what the design draws; a need it doesn't draw waits for a round, never improvised in the code. Logic with no pixels is exempt, and looks come second to the data: a round never holds up the recorder.

| Step | What happens |
|---|---|
| A need | What a screen needs and the design doesn't draw goes to the design with its rule decided: what the app does, in every case. Until a round answers it, the code does only what the rule says, or leaves the part out |
| Logic | While the round is drawn, what the rule decides with no pixels is built |
| Build | The round's tokens become `design/tokens.css`, and each screen is built from its board, then drawn by the app beside it in the desktop browser |
| QA | The app runs in the desktop browser with the stand-in recorder, then on the phone |
| Close | The round's build lands on the maintainer's word. What the build or the QA finds goes back to the design as a point release |

Whoever draws a round doesn't build it: a design drawn to match the code its author is about to write isn't a design. A round takes the version of the app it is built into, such as 0.10.2; the first five, before that, were v1 to v5.

## How it is tested

| Layer | What | When |
|---|---|---|
| The contracts | The recorder's example read by the format's reader; every example answer read by the app and drawn; answers from a newer server, with parts this app doesn't know | Every change |
| The trip to the server | The recorder's sending against a fake server, in Kotlin: closed mid-upload, stopped by the system, no signal, every refusal, the switch turned meanwhile, a recording that can't be opened, a drive deleted on its way, a result that can't be written, either kind of build | Every change |
| The trip back | The reader against a fake recorder and server: closed before and after each step, no signal, a server that isn't taking calls, a drive it lost or couldn't read, one deleted meanwhile, a full storage, a result that can't be kept, an update from before 0.12.0 | Every change |
| Old results | A saved result of every shape phones hold (`app/src/saved/`), drawn whole. Those files are never changed: where one isn't drawn, the app is put right | Every change |
| The words of a failure | The app's list against the design's, sentence for sentence | Every round's build |
| The ways through the app | The app drawn on a device that isn't there, and every control on every screen pressed, with the phone's Back, on a new phone and on every kind of bad day: nothing dead, no dead end, nothing out of reach, and each one leading where [the map](navigation.md) says | Every change |
| The screens | Each state drawn by the app beside its option of the design, in the browser, and the design system's check, `npm run design` | Every change to a screen |
| The licenses | The list the app shows against what ships: every library in it, at its version, with its copyright line and its license's text (`npm run notices -- --check`) | Every change |
| All of the above that runs without a person and needs only this repository | `npm run verify`, on the PC before a push that changes more than pages, and on GitHub after every push, from a clean copy. GitHub runs it free for a public repository, and `main` there can't be rewritten or deleted | Every push |
| The phone | The debug app over USB (`npm run phone`), then real drives | Each version |
| Memory | The debug app's, its web view's with it, against [Google Play's thresholds](https://support.google.com/googleplay/android-developer/answer/18852573) for the phone's size, while it records, is locked and sends (`npm run phone -- memory`) | A change to what records or sends |
