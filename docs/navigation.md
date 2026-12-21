# Navigation

Every screen and popup in the app, every control on each, and where it leads. How the screens look is the [design system's](design/system.md); how a drive moves behind them is in [How it is built](architecture.md#a-drive-from-stop-to-its-answer).

Four things hold everywhere:

- **No dead ends.** From every screen and popup, its own controls lead back to the check screen.
- **The phone's Back goes where the screen's own way back goes.** It leaves the app from the screens the app can open on, and from the page that says something went wrong. A recording under way goes on.
- **Nothing is dead.** Every control does something wherever it shows, and what fails says so where it was pressed.
- **Nothing is lost by looking away.** Left and come back to, the app is where it was. A drive on its way goes on without its screen, and its row says how far it has got.

A test holds this page. [`navigation.test.ts`](../app/src/navigation/navigation.test.ts) draws the app on a device that isn't there and presses every control it can reach: on a new phone, on one in use, and on every kind of bad day, such as no signal, location refused, storage full or a busy server. Then it compares where each one led with the lines below. A control that leads somewhere new fails it until its line is here, and so does a line that is no longer so. It can't see whether a control is covered or off the edge of a screen; that is looked at in the browser and on a phone.

## The ways on

The ways back are left out, among them whatever ends on the check screen; they are in the tables.

```mermaid
flowchart TD
  first["Why the app asks for location, at the first open"] -->|Agree, Not now| sending["Each drive is sent, at the first open"]
  sending -->|Continue| check["The check screen"]
  check -->|Vehicles| vehicles["Vehicles"]
  check -->|Settings| settings["Settings"]
  check -->|How to run the test| guide["How to run the test, from its link"]
  check -->|Start, no vehicle saved| addstart["Add a vehicle, from Start"]
  check -->|Start| pick["Which vehicle is this drive on?"]
  check -->|a row, See an example result| results["Results"]
  check -->|a row, no result yet| reading["A drive on its way"]
  check -->|Delete, on a row| delete["Delete this recording?"]
  addstart -->|Save| pick
  pick -->|Add a vehicle| addpick["Add a vehicle, from the pick"]
  addpick -->|Save| pick
  pick -->|Start, the first time| guidestart["How to run the test, from Start"]
  pick -->|Start, location to be asked for| location["Why the app asks for location, at Start"]
  pick -->|Start| recording["The check screen, recording"]
  guidestart -->|Start, location to be asked for| location
  guidestart -->|Start| recording
  location -->|Agree| recording
  recording -->|Stop| reading
  recording -->|Stop, the result in already| results
  recording -->|Vehicles| vehicles
  recording -->|Settings| settings
  recording -->|Delete, on a row| delete
  results -->|an answer| answer["An answer"]
  results -->|How it was read| how["How it was read"]
  vehicles -->|Add a vehicle| add["Add a vehicle, from Vehicles"]
  vehicles -->|a vehicle| edit["Edit the vehicle"]
  vehicles -->|Remove, on a row| remove["Remove the vehicle?, from Vehicles"]
  edit -->|Remove this vehicle| removeform["Remove the vehicle?, from its form"]
  add -->|Save| vehicles
  edit -->|Save| vehicles
  remove -->|Remove it| vehicles
  removeform -->|Remove it| vehicles
```

## Every control

"Stays" is a control that changes only the page it is on.

### The first open

| On | Press | Leads to | When |
|---|---|---|---|
| Why the app asks for location, at the first open | Agree | Each drive is sent, at the first open | The device asks for location in between, and any answer goes on |
| Why the app asks for location, at the first open | Not now | Each drive is sent, at the first open | The device isn't asked until a Start |
| Each drive is sent, at the first open | Keep each drive | stays | The switch turns |
| Each drive is sent, at the first open | Privacy policy | the device’s browser | |
| Each drive is sent, at the first open | Privacy policy | stays | There is no browser: the address shows under it |
| Each drive is sent, at the first open | Continue | The check screen | The app opens there from then on |
| Why the app asks for location, at the first open / Each drive is sent, at the first open | The phone’s Back | leaves the app | Until Continue, the app closed and opened again starts from the first page |

### The check screen

| On | Press | Leads to | When |
|---|---|---|---|
| The check screen | Start | Add a vehicle, from Start | No vehicle is saved: a recording is always on one |
| The check screen | Start | Which vehicle is this drive on? | |
| The check screen | How to run the test | How to run the test, from its link | |
| The check screen | See an example result | Results | The example's |
| The check screen, recording | Stop | A drive on its way | Its result takes the screen's place once it is in |
| The check screen, recording | Stop | Results | The result is in already, or there can't be one, and why |
| The check screen, recording | Stop | The check screen | The recording is gone from the device: the list says so |
| The check screen, recording | Stop | stays | It couldn't be stopped: it says so, and the recording goes on |
| The check screen / The check screen, recording | Vehicles | Vehicles | |
| The check screen / The check screen, recording | Settings | Settings | |
| The check screen / The check screen, recording | A recording’s row | Results | The result is in, or there can't be one, and why |
| The check screen / The check screen, recording | A recording’s row | A drive on its way | There is no result yet; a drive that wasn't sent or read goes again |
| The check screen / The check screen, recording | A recording’s row | stays | The recording is gone from the device: the list says so |
| The check screen / The check screen, recording | Delete, on a row | Delete this recording? | |
| The check screen / The check screen, recording | Try again | stays | The list couldn't be shown |
| The check screen / The check screen, recording | Report it | the device’s mail app | Under a Start, a Stop or a list that failed |
| The check screen / The check screen, recording | Report it | stays | There is no mail app: the address takes its place |
| The check screen / The check screen, recording | The phone’s Back | leaves the app | |
| Delete this recording? | Delete it | The check screen | One that couldn't be deleted is still listed, and the list says so |
| Delete this recording? | Keep it / The phone’s Back | The check screen | |

### From Start to a recording

| On | Press | Leads to | When |
|---|---|---|---|
| Add a vehicle, from Start | Save | Which vehicle is this drive on? | The new one is chosen |
| Add a vehicle, from Start | Cancel / The phone’s Back | The check screen | |
| Which vehicle is this drive on? | A vehicle / Where is the device? | stays | Start waits for a place |
| Which vehicle is this drive on? | Add a vehicle | Add a vehicle, from the pick | |
| Which vehicle is this drive on? | Start | How to run the test, from Start | The first time on this device |
| Which vehicle is this drive on? | Start | Why the app asks for location, at Start | The device is about to ask for location |
| Which vehicle is this drive on? | Start | The check screen, recording | |
| Which vehicle is this drive on? | Start | The check screen | It couldn't be started: it says why under Start |
| Which vehicle is this drive on? | Cancel / The phone’s Back | The check screen | |
| Add a vehicle, from the pick | Save | Which vehicle is this drive on? | The new one is chosen |
| Add a vehicle, from the pick | Cancel / The phone’s Back | Which vehicle is this drive on? | As it was |
| How to run the test, from Start | Where the device goes / The road test / Next | stays | The page turns |
| How to run the test, from Start | Start | Why the app asks for location, at Start | The device is about to ask for location |
| How to run the test, from Start | Start | The check screen, recording | |
| How to run the test, from Start | Start | The check screen | It couldn't be started: it says why under Start |
| How to run the test, from Start | Close / The phone’s Back | Which vehicle is this drive on? | As it was, with nothing recorded |
| Why the app asks for location, at Start | Agree | The check screen, recording | The device asks, and location is allowed |
| Why the app asks for location, at Start | Agree | The check screen | Location is refused: it says why nothing was recorded |
| Why the app asks for location, at Start | Not now / The phone’s Back | The check screen | It says why nothing was recorded |

### A drive and its results

| On | Press | Leads to | When |
|---|---|---|---|
| A drive on its way | Back / Back to Recordings / The phone’s Back | The check screen | The drive goes on |
| Results | An answer’s row | An answer | |
| Results | How it was read | How it was read | |
| Results | Report it | the device’s mail app | The recording couldn't be opened |
| Results | Report it | stays | There is no mail app: the address takes its place |
| Results | Back / The phone’s Back | The check screen | |
| An answer | Time or Speed / The chart / The speed under the chart | stays | |
| An answer / How it was read | Back / The phone’s Back | Results | |

### Vehicles, the guide and Settings

| On | Press | Leads to | When |
|---|---|---|---|
| Vehicles | Add a vehicle | Add a vehicle, from Vehicles | |
| Vehicles | A vehicle’s row | Edit the vehicle | |
| Vehicles | Remove, on a row | Remove the vehicle?, from Vehicles | |
| Vehicles | Back / The phone’s Back | The check screen | |
| Add a vehicle, from Vehicles / Add a vehicle, from Start / Add a vehicle, from the pick / Edit the vehicle | Name / Drive / Tire size / Axle ratio / Cylinders / Transmission | stays | |
| Add a vehicle, from Vehicles / Add a vehicle, from Start / Add a vehicle, from the pick / Edit the vehicle | Save | stays | An answer has to change, and the cursor goes to it; or the device is out of space, and it says so |
| Add a vehicle, from Vehicles / Edit the vehicle | Save | Vehicles | |
| Add a vehicle, from Vehicles / Edit the vehicle | Cancel / The phone’s Back | Vehicles | Nothing is kept |
| Edit the vehicle | Remove this vehicle | Remove the vehicle?, from its form | |
| Remove the vehicle?, from Vehicles / Remove the vehicle?, from its form | Remove it | Vehicles | |
| Remove the vehicle?, from Vehicles / Remove the vehicle?, from its form | Remove it | stays | It couldn't be removed, and it says so |
| Remove the vehicle?, from Vehicles | Keep it / The phone’s Back | Vehicles | |
| Remove the vehicle?, from its form | Keep it / The phone’s Back | Edit the vehicle | As it was |
| How to run the test, from its link | Where the device goes / The road test / Next | stays | The page turns |
| How to run the test, from its link | Done / Close / The phone’s Back | The check screen | |
| Settings | Keep each drive | stays | The switch turns |
| Settings | Privacy policy | the device’s browser | |
| Settings | Privacy policy | stays | There is no browser: the address shows under it |
| Settings | Back / The phone’s Back | The check screen | |

### When a screen can't be drawn

| On | Press | Leads to | When |
|---|---|---|---|
| Something went wrong | Reload | The app, opened again | On its check screen, a recording still going |
| Something went wrong | Report it | the device’s mail app | |
| Something went wrong | Report it | stays | There is no mail app: the address takes its place |
| Something went wrong | The phone’s Back | leaves the app | |

## Outside the app's own screens

- The device's own prompt for location, its browser and its mail app are the device's: each comes back to the screen that opened it.
- On a device whose web view is too old for the app, one page with no controls says what to update ([`too-old.html`](../app/public/too-old.html)). The phone's Back leaves it, by [`MainActivity.java`](../app/android/app/src/main/java/com/ouspenski/buttometer/MainActivity.java), since no code of the app runs there.
