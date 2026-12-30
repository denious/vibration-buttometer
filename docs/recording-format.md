# The recording format, version 1

One open file a drive, written by the recorder as the samples arrive and read by anything that reads a CSV. It is the contract between the recorder and whatever reads a drive, so every version ever written stays readable. The reader here is `parseRecording` in `format/src/recording.ts`.

## What it holds

| Part | Holds |
|---|---|
| Samples | Time from the drive's start and acceleration x, y and z in m/s², at the phone's own rate |
| Road speed | GPS speed and accuracy, on the same clock. Never position |
| The phone | Model, sensor, the rate asked for and the rate got |
| The profile | The answers about the vehicle: which wheels drive, gas or electric, the shafts it has, the tire sizes, the axle ratio, the cylinders, and where the phone rode. Never anything that names the vehicle |
| Diagnostics | The build, the gaps and the counts over the drive, noted every half minute while recording and at Stop, and any fault the moment it happens |

There is no position, no date or time of day, and no ID for the phone, the install or the person in it.

## The file

UTF-8 text, named by 128 random bits as hex (`3f9a0c21….csv`), never by a date. The name is the drive's ID on the server. Older recordings have names of 8 digits. A spreadsheet or `pandas.read_csv(path, comment="#")` reads it as it is. An example written by the recorder's own code is [`fixtures/recording-v1.csv`](../fixtures/recording-v1.csv): the recorder's tests write it, and every reader's tests read it. Shortened here where the lines show `…`:

```
# vibration-buttometer recording
# format=1
# app={"name":"Vibration Buttometer","version":"0.0.1"}
# phone={"maker":"Google","model":"Pixel 9","android":"17"}
# sensor={"name":"ICM45631 Accelerometer","vendor":"Invensense","min_delay_us":2500,"asked_us":0}
# profile={"layout":"rear","tire":"LT245/75R16","axle":4.1,"cylinders":8}
t,ax,ay,az,speed,speed_acc
0.000000000,-0.87508,9.13014,2.46229,,
0.002478100,-0.92005,9.03834,2.37797,,
0.512345000,,,,13.41,0.38
…
# progress={"at":30.000412,"samples":12106,"gps":60,"seconds":29.9981,"rate_hz":403.553,"gaps":0,"gap_seconds":0}
…
# end={"samples":363180,"gps":1798,"seconds":900.012,"rate_hz":403.533,"gaps":0,"gap_seconds":0,"stopped":"stop"}
```

| Part | Rule |
|---|---|
| Notes | A line starting with `#`, anywhere in the file. The first line is exactly `# vibration-buttometer recording`; every other note is `# key=value`, its value one line of JSON. A note can repeat, and a reader keeps the last of each; it keeps the notes it doesn't know and skips nothing else |
| `format` | The version, a whole number. A reader refuses a version newer than it knows |
| `app`, `phone`, `sensor` | The build that wrote it; the phone's maker, model and Android version; the accelerometer's name, maker, the shortest delay it claims and the delay asked for (0: its fastest) |
| `profile` | The answers to the questions, [part by part](#the-profile), or `null`. Nothing that names the vehicle |
| `source` | Only on a converted recording: where it came from, such as `{"kind":"phyphox","version":"1.2.1"}` |
| The columns | One header row, `t,ax,ay,az,speed,speed_acc`, after the opening notes |
| `t` | Seconds from Start, nine decimals: whole nanoseconds, the sensor's own unit, so nothing is rounded away. Never a date or a clock time. Samples and GPS fixes share this clock |
| A sample | `ax`, `ay` and `az` in m/s², five decimals, gravity included, along the phone's own axes; `speed` and `speed_acc` empty |
| A GPS fix | `speed` and its accuracy in m/s, two decimals, `speed_acc` empty when the phone gives none; `ax` to `az` empty. Never a position |
| Order | Rows go in as they arrive: each kind in time order, the two kinds interleaved as they came |
| `progress` | Every 30 seconds while recording, written through to the file at once: when (`at`, seconds from Start) and the counts so far, as in `end` |
| `error` | The moment something fails: when, where (`sensor`, `gps` or `crash`), what it was, its message and its stack trace (`trace`, causes included, cut to 4000 characters). The screen never shows these; it shows a sentence written for it. A failure while recording ends the recording there, closed with its `end` note; a crash elsewhere in the app leaves this note as the process goes down |
| `end` | Written at Stop, or when the recording ends on its own: the samples and fixes written, the seconds from the first sample to the last, the rate, the gaps and the seconds they lost, and how it ended: `stop`, `limit` (it reached an hour and stopped itself), `error`, `ended` (the system stopped the service) or `converted`. A recording cut off has no `end`: its last `progress` and any `error` say how far it got, and a reader works out the rest from the rows, which are on disk to within the last second. Every line ends in a newline, so a file that doesn't was cut mid-line, and a reader drops that last line |
| A gap | An interval between samples more than five times the typical interval. The recorder counts it live against the sensor's shortest delay; a reader counts it against the median interval |

A new part that an older reader can skip keeps the version; anything that changes how a row reads raises it.

## The profile

Read by `profileOf` in `format/src/profile.ts`. Every part but `layout` may be missing or `null`, and a recording from before one was asked has none.

| Part | Holds | Where it is missing |
|---|---|---|
| `layout` | Which wheels drive: `rear`, `front`, `awd`, `4wd`, or `none` for a motorcycle or a scooter | The profile is refused |
| `power` | `gas`, a diesel and a hybrid among them, or `electric` | Read as gas |
| `driveshaft` | Whether the vehicle has a shaft that turns at the axle ratio: `true` or `false` | As a vehicle of that drive and power starts, by the table in `format/src/parts.ts` |
| `halfShafts` | The driven axles with half shafts: `front`, `rear`, `both` or `none` | The same |
| `tire` | The size as the sidewall has it: `265/50R20`, `33x12.50R15`, `110/80-14` | |
| `tireRear` | The rear's, where it is another size; `tire` is then the front's | All the tires are of one size |
| `axle` | The axle ratio, the rear's on all-wheel drive | The owner doesn't know it |
| `cylinders` | How many | |
| `spot` | Where the phone rode: `rail`, `floor` or `frame` | |

Parts a vehicle of that drive and power can't have together, such as front-wheel drive with a driveshaft, are refused. A recording from before 0.11.1 may also hold `transmission`, `stepped` or `cvt`, which the app no longer asks.

## What is sent of it

The recording, with its notes cut to the ones `SENT_NOTES` names in the recorder's `Payload.kt`, so a note added later goes only once it is named there. Everything else goes as the file has it, compressed with gzip. The vehicle's name and when the recording started are the app's own, kept on the phone beside the file and never in it.

The file stays on the phone until the drive's result is kept there ([how](architecture.md#a-drive-from-stop-to-its-answer)).
