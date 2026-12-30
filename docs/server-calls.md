# The server's calls

What the app and the server say to each other. The shapes are in `format/src/server.ts` and `format/src/results.ts`, and both sides are tested against the same example answers, [`fixtures/answers/`](../fixtures/answers/). How a drive is read and kept is the server's own and isn't here.

A drive is known by its ID: the recording's own random name, 32 hex digits. It belongs to that one drive, never to the phone, the install or the person, and knowing it is what lets a phone ask for the answer.

| Call | Does | Answers |
|---|---|---|
| `PUT /v1/drives/{id}?keep=yes` or `keep=no` | Takes a recording in the [recording format](recording-format.md), compressed with gzip, its length in `Content-Length`. `keep=no` is the switch turned off: the drive is read, then deleted. Sent again, it is answered the same way and isn't read twice | 202, taken |
| `GET /v1/drives/{id}` | Asks for the answer. The request is held until there is one, up to 25 s; with `?hold=no` it is answered as things stand | 200 with the answer, or 202 while it is still being read |
| `DELETE /v1/drives/{id}` | Says the phone has what it came for. A drive that isn't kept is deleted; a kept one stays, and this ID no longer leads to it | 204 |

A drive is sent by itself once its recording ends, with the app open or closed, or once there is a network ([how](architecture.md#sending-with-the-app-closed)). The request says nothing about the phone beside the recording: its `User-Agent` is `vibration-buttometer`. One drive that can't go for want of a signal, a server that isn't taking any, or an app too old stops the rest until the next round, so a phone with many drives waiting makes one try and not one each. A round comes when a recording ends, when the network is back, when the time the server gave is over, and when the app is opened or comes back to the front; after a try that failed on the network, each one comes later than the last.

The app asks for the answers on every open, on coming back to the front and once there is a signal again. The drive on screen is asked for with three held requests; every other drive, and that one after its three, is asked about as things stand, every 30 s while the app is in front.

A phone that never says so loses nothing by it: the server does the same by itself within 48 hours. Asked about a drive after that, it answers `not-here`, and the app sends the drive again.

## An answer

| `state` | Means | Beside it |
|---|---|---|
| `reading` | Taken, and still being read. Not a failure, however long it takes | |
| `read` | Read | `results`: the answers with their stars and charts, or `unreadable` with why: `gps` (no GPS speed), `short` (too little driving) or `vehicle` (no answers for its vehicle). `shape`: the version of `results`. `readBy`: what read it, for the diagnostics only |
| `failed` | Tried, and not read. Ours to look at | |

`shape` is 5. What it added to 4:

| Part of `results` | Holds |
|---|---|
| `driveshaft`, `halfShafts` | The vehicle's parts the answers rest on, as the [recording's profile](recording-format.md#the-profile) has them |
| `tires` | On a vehicle with two tire sizes: the sizes, and each axle's turns a mile, or why the two weren't told apart |
| `axle`, on an answer | The axle whose tires it rates. The same answer then stands once for each |
| `efforts`, on an answer | Each braking, or each pull away from a stop: when, the speed, how hard in g, the vibration it added, and whether it was moderate or harder, and so counted (`rated`) |
| `ratedFrom`, beside `efforts` | Where on their chart the bands begin, in g |
| `why`, on an answer | Two more reasons it wasn't checked: `light`, too few brakings or pulls hard enough, and `ratio`, no axle ratio entered or read from the drive |

## A refusal

`{"error": "…"}`, under its status:

| Status | `error` | What the app does |
|---|---|---|
| 400 | `not-a-recording` | Says the drive wasn't read, which is ours to look at, and sends it again only when its row is tapped |
| 404 | `not-here` | Asked about: sends the drive, or sends it again. Said to a drive being sent, it is as a 429 |
| 405 | `no-such-call` | As a 400 |
| 410 | `app-too-old`: this version of the address is no longer served | Says the app needs updating. Nothing on the phone is lost: the drives are read after the update |
| 411 | `no-length` | As a 400 |
| 413 | `too-large` | As a 400 |
| 429 | `later`: the day's ceiling, or too many at once. `Retry-After` says when to try again, in seconds | Says the server isn't taking drives now, sends nothing until then (a minute, where it doesn't say, and never more than a day), and then goes on by itself, with the app open or closed |
| 500 | `ours` | As a 429 |

The reason in the body goes before the status. A reason the app doesn't know, or an answer that isn't the server's, such as a redirect, is taken as a 500.

## How it changes

An app stays on a phone for years, so the server goes on answering the oldest one in use. Parts are only added. The app passes by what it doesn't know: an answer it has no words for is left out, and a state or a reason it doesn't know is taken as not read. `shape` goes up when a part is added that a newer app needs. A result kept on the phone stays as it is, since its recording is gone: every app from 0.12.0 on draws shape 5 and each one after it. Only a lower one, from an app that kept every recording, is asked for again: the app sends one such drive ahead of the rest. Where an answer comes back with a lower `shape` than the app needs, it says the server is unavailable and tries again an hour later, so the server is brought up before such an app goes out. A part taken away, or one whose meaning changes, is a new address beside this one (`/v2/`), and when the old one ends it answers 410.
