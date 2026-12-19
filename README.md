# Vibration Buttometer

![Vibration Buttometer](logo/banner.png)

A free phone app, Android first and then iPhone, that finds where a vehicle's shake comes from. It asks a few questions about the vehicle, shows where the phone goes, and the driver presses Start before rolling. After one road test it rates what an owner can act on, such as wheel balance, driveshaft balance or the U-joints, from one star to five, worst first, each with its chart through the drive.

It is a guide, not a certified measurement.

**Where it stands:** in development, with no release yet.

## Why the code is public

**So anyone can check what it takes.** The app chooses what leaves the phone, and all of the app is here. The server that reads the drives is private, but it gets only what this code sends it, so all it can know is in plain sight. A drive holds the shake, the GPS speed, the phone's model and the answers about the vehicle. It holds no position, no date or time of day, no name, and no ID for the person, the phone or the install. [The list of what is sent](app/src/sending.ts) is short and a test holds it, what a recording holds is an [open format](docs/recording-format.md), and what the app and the server say to each other is [written down](docs/server-calls.md). The one thing a phone shows any server it calls, its IP address, isn't kept.

**Because nothing in it is a secret.** An Android app can be taken apart and read by anyone who has it, whether its code is public or not. So there is no key, token or password in this one, and nothing about it counts on the code being hard to see: [the rules it is built to](docs/architecture.md#nothing-in-the-app-is-secret).

## How it works

Each turning part shakes the vehicle at its own rate. The tires turn at a rate set by road speed and tire size; a driveshaft, where there is one, turns at the axle ratio times that; the engine turns at its rpm. The phone records its accelerometer at full rate with GPS speed beside it, and the shake is named by the part whose speed it follows.

This repository holds the app: it asks, records, sends the recording to be read, and draws the answer. The reading itself runs on a private server.

## What it keeps to

- Free: no ads and no account.
- Each drive is sent to be read, under a random ID of its own. It is kept to improve the reading unless a switch is off; then it is deleted once read.

## Build and run it

It needs Node 24 or later; the Android build also needs JDK 21 and the Android SDK, with `JAVA_HOME` and `ANDROID_HOME` set.

```
npm install
npm run dev        the app in the browser, with a stand-in recorder and example answers
npm run verify     every check and test
npm run apk        the debug APK
```

A build knows its server by `VITE_SERVER`, an address such as `https://drives.example.com`, set when it is built. Built without one, it records, and its drives wait on the phone.

## Where things are

| Folder | What lives there |
|---|---|
| `app/` | The app: its screens in React and TypeScript, and its Android project from Capacitor |
| `recorder/` | The recorder: a Capacitor plugin, native Kotlin on Android, with a stand-in for the browser |
| `format/` | What the app shares with the server: the recording format's reader, the vehicle's profile, the result's shape, the calls |
| `fixtures/` | An example recording written by the recorder's own code, and example answers |
| `design/` | The newest design round: the spec the screens are built to |
| `scripts/` | The design system's check, the phone over USB, and the check that this repository stands alone |
| `docs/` | [How it is built](docs/architecture.md), [the recording format](docs/recording-format.md), [the server's calls](docs/server-calls.md), [the design system](docs/design/system.md) and [its rounds](docs/design/rounds.md) |

## Taking part

Faults and ideas are welcome as [issues](CONTRIBUTING.md). A security hole goes [by mail](SECURITY.md).

## License

Copyright (C) 2026 Denis Ouspenski

All rights reserved: the code is here to be read, and not to be reused. See [LICENSE](LICENSE). The libraries it is built with keep their own licenses, as do the Android project's parts that came from [Capacitor](https://github.com/ionic-team/capacitor) (MIT) and the [Gradle](https://github.com/gradle/gradle) wrapper (Apache-2.0).
