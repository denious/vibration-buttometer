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
  first["The first screens"] -->|Next, Skip| understand["Your responsibility, after the first screens"]
  first -->|See an example result| results["Results"]
  understand -->|Continue| check["The check screen"]
  alone["Your responsibility, alone"] -->|Continue| check
  check -->|Vehicles| vehicles["Vehicles"]
  check -->|Settings| settings["Settings"]
  settings -->|Open-source licenses| licenses["Open-source licenses"]
  licenses -->|a library| license["A library and its license"]
  check -->|Instructions| instructions["Instructions"]
  instructions -->|See an example result| results
  check -->|Record a drive, no vehicle saved| addstart["Add a vehicle, from Record a drive"]
  check -->|Record a drive| pick["Choose the vehicle"]
  check -->|a row, See an example result| results
  check -->|a row, no result yet| reading["A drive on its way"]
  check -->|a row, its result can't be read off the device| broken["Something went wrong"]
  check -->|Delete, on a row| delete["Delete this drive?"]
  addstart -->|Save| pick
  pick -->|Add a vehicle| addpick["Add a vehicle, from the pick"]
  addpick -->|Save| pick
  pick -->|Next, an answer missing on the vehicle| editpick["Edit the vehicle, from the pick"]
  editpick -->|Save| pick
  pick -->|Next, location to be asked for| location["Location access is required"]
  location -->|Agree| ready["Get ready"]
  location -->|Agree, Get ready turned off| pick
  pick -->|Next| ready
  ready -->|Start recording| recording["The check screen, recording"]
  pick -->|Start recording, Get ready turned off| recording
  recording -->|Stop| reading
  recording -->|Stop, the result in already| results
  recording -->|Vehicles| vehicles
  recording -->|Settings| settings
  recording -->|Delete, on a row| delete
  results -->|an answer| answer["An answer"]
  answer -->|Enter the axle ratio| editanswer["Edit the vehicle, from an answer"]
  editanswer -->|Save| answer
  vehicles -->|Add a vehicle| add["Add a vehicle, from Vehicles"]
  vehicles -->|a vehicle| edit["Edit the vehicle"]
  vehicles -->|Remove, on a row| remove["Remove the vehicle?, from Vehicles"]
  edit -->|Remove this vehicle| removeform["Remove the vehicle?, from its form"]
  editpick -->|Remove this vehicle| removeform
  editanswer -->|Remove this vehicle| removeform
  add -->|Save| vehicles
  edit -->|Save| vehicles
  remove -->|Remove it| vehicles
  removeform -->|Remove it| vehicles
  removeform -->|Remove it, from an answer| answer
```

## Every control

"Stays" is a control that changes only the page it is on.

### The first open

| On | Press | Leads to | When |
|---|---|---|---|
| The first screens | Next / Back | stays | The screen turns, one of the six |
| The first screens | Next | Your responsibility, after the first screens | From the last one |
| The first screens | Skip | Your responsibility, after the first screens | |
| The first screens | See an example result | Results | The example's, and Back returns to the same screen |
| The first screens | The phone’s Back | stays | The screen before it |
| The first screens | The phone’s Back | leaves the app | From the first one. The app opened again starts there |
| Your responsibility, after the first screens / Your responsibility, alone | I understand | stays | The box turns |
| Your responsibility, after the first screens / Your responsibility, alone | Continue | stays | The box isn't ticked: it says so, and the cursor goes to it |
| Your responsibility, after the first screens / Your responsibility, alone | Continue | The check screen | The app opens there from then on |
| Your responsibility, after the first screens | Back / The phone’s Back | The first screens | The one it was opened from |
| Your responsibility, alone | The phone’s Back | leaves the app | It opens alone on a device that had the app before this page was in it |

### The check screen

| On | Press | Leads to | When |
|---|---|---|---|
| The check screen | Record a drive | Add a vehicle, from Record a drive | No vehicle is saved: a recording is always on one |
| The check screen | Record a drive | Choose the vehicle | |
| The check screen | Instructions | Instructions | |
| The check screen | See an example result | Results | The example's |
| The check screen, recording | Stop | A drive on its way | Its result takes the screen's place once it is in |
| The check screen, recording | Stop | Results | The result is in already, or there can't be one, and why |
| The check screen, recording | Stop | The check screen | The recording is gone from the device: the list says so |
| The check screen, recording | Stop | stays | It couldn't be stopped: it says so, and the recording goes on |
| The check screen / The check screen, recording | Vehicles | Vehicles | |
| The check screen / The check screen, recording | Settings | Settings | |
| The check screen / The check screen, recording | A drive’s row | Results | The result is in, or there can't be one, and why |
| The check screen / The check screen, recording | A drive’s row | A drive on its way | There is no result yet; a drive that wasn't sent or read goes again |
| The check screen / The check screen, recording | A drive’s row | stays | Its recording is gone from the device: the list says so |
| The check screen | A drive’s row | Something went wrong | The device can't read its own copy of the result. Nothing is lost by it |
| The check screen / The check screen, recording | Delete, on a row | Delete this drive? | |
| The check screen / The check screen, recording | Try again | stays | The list couldn't be shown |
| The check screen / The check screen, recording | Report it | the device’s mail app | Under a Stop or a list that failed |
| The check screen, recording | Report it | stays | There is no mail app: the address takes its place |
| The check screen / The check screen, recording | The phone’s Back | leaves the app | |
| Delete this drive? | Delete it | The check screen | One that couldn't be deleted is still listed, and the list says so |
| Delete this drive? | Keep it / The phone’s Back | The check screen | |

### From Record a drive to a recording

The last tap before a recording is always Start recording: on Get ready, or on the choice of the vehicle once Get ready is turned off.

| On | Press | Leads to | When |
|---|---|---|---|
| Add a vehicle, from Record a drive | Save | Choose the vehicle | The new one is chosen |
| Add a vehicle, from Record a drive | Cancel / The phone’s Back | The check screen | |
| Choose the vehicle | A vehicle / Choose where the device goes | stays | The last button waits for a place |
| Choose the vehicle | Add a vehicle | Add a vehicle, from the pick | |
| Choose the vehicle | Next | Edit the vehicle, from the pick | The vehicle was saved before an answer was required, such as its tire size. With Get ready turned off, Next stands where Start recording does |
| Choose the vehicle | Next | Location access is required | The device is about to ask for location |
| Choose the vehicle | Next | Get ready | |
| Choose the vehicle / Get ready | Start recording | The check screen, recording | |
| Choose the vehicle / Get ready | Start recording | stays | It couldn't be started: it says why above the button |
| Choose the vehicle / Get ready | Start recording | The check screen | A recording was already running |
| Choose the vehicle / Get ready | Report it | the device’s mail app | |
| Choose the vehicle / Get ready | Report it | stays | There is no mail app: the address takes its place |
| Choose the vehicle | Cancel / The phone’s Back | The check screen | |
| Add a vehicle, from the pick | Save | Choose the vehicle | The new one is chosen |
| Edit the vehicle, from the pick | Save | Choose the vehicle | |
| Add a vehicle, from the pick / Edit the vehicle, from the pick | Cancel / The phone’s Back | Choose the vehicle | As it was |
| Location access is required | Agree | Get ready | The device asks, and location is allowed |
| Location access is required | Agree | Choose the vehicle | The same, with Get ready turned off |
| Location access is required | Agree | stays | Location is refused, or only an approximate one is allowed: it says what to change |
| Location access is required | Not now / The phone’s Back | The check screen | It says that nothing was recorded |
| Get ready | Don’t show again | stays | The same choice is in Settings |
| Get ready | Back / The phone’s Back | Choose the vehicle | As it was, with nothing recorded |

### A drive and its results

| On | Press | Leads to | When |
|---|---|---|---|
| A drive on its way | Back / Back to Drives / The phone’s Back | The check screen | The drive goes on |
| Results | An answer’s row | An answer | |
| Results | Report it | the device’s mail app | The recording couldn't be opened |
| Results | Report it | stays | There is no mail app: the address takes its place |
| Results | Back / The phone’s Back | The check screen | |
| Results | Back / The phone’s Back | The first screens / Instructions | The example, opened from there |
| An answer | A view of the chart / The chart / The speed under the chart | stays | |
| An answer | Enter the axle ratio | Edit the vehicle, from an answer | None was entered, and the vehicle is still saved. The cursor goes to its box |
| Edit the vehicle, from an answer | Save | An answer | The next drive is read with it; this one isn't read again |
| Edit the vehicle, from an answer | Cancel / The phone’s Back | An answer | Nothing is kept |
| An answer | Back / The phone’s Back | Results | |

### Vehicles, Instructions and Settings

| On | Press | Leads to | When |
|---|---|---|---|
| Vehicles | Add a vehicle | Add a vehicle, from Vehicles | |
| Vehicles | A vehicle’s row | Edit the vehicle | |
| Vehicles | Remove, on a row | Remove the vehicle?, from Vehicles | |
| Vehicles | Back / The phone’s Back | The check screen | |
| Add a vehicle, from Vehicles / Add a vehicle, from Record a drive / Add a vehicle, from the pick / Edit the vehicle / Edit the vehicle, from the pick / Edit the vehicle, from an answer | Name / Drive / Power / Vehicle parts / Axle ratio / Cylinders / Tire size units / A tire size’s boxes / A different size at the rear | stays | What the vehicle can't have is closed |
| Add a vehicle, from Vehicles / Add a vehicle, from Record a drive / Add a vehicle, from the pick / Edit the vehicle / Edit the vehicle, from the pick / Edit the vehicle, from an answer | Save | stays | An answer is missing or has to change, and the cursor goes to it; or the device is out of space, and it says so |
| Add a vehicle, from Vehicles / Edit the vehicle | Save | Vehicles | |
| Add a vehicle, from Vehicles / Edit the vehicle | Cancel / The phone’s Back | Vehicles | Nothing is kept |
| Edit the vehicle / Edit the vehicle, from the pick / Edit the vehicle, from an answer | Remove this vehicle | Remove the vehicle?, from its form | |
| Remove the vehicle?, from Vehicles / Remove the vehicle?, from its form | Remove it | Vehicles | |
| Remove the vehicle?, from its form | Remove it | An answer | The form was opened from there |
| Remove the vehicle?, from Vehicles / Remove the vehicle?, from its form | Remove it | stays | It couldn't be removed, and it says so |
| Remove the vehicle?, from Vehicles | Keep it / The phone’s Back | Vehicles | |
| Remove the vehicle?, from its form | Keep it / The phone’s Back | Edit the vehicle / Edit the vehicle, from the pick / Edit the vehicle, from an answer | The form, as it was |
| Instructions | See an example result | Results | The example's |
| Instructions / Get ready | buttometer.ouspenski.com/steps | the device’s browser | |
| Instructions / Get ready | buttometer.ouspenski.com/steps | stays | There is no browser: it says so under the address |
| Instructions | Back / The phone’s Back | The check screen | |
| Settings | Get ready before each recording / Keep each drive | stays | The switch turns |
| Settings | Privacy policy | the device’s browser | |
| Settings | Privacy policy | stays | There is no browser: the address shows under it |
| Settings | Open-source licenses | Open-source licenses | At its top |
| Settings | Back / The phone’s Back | The check screen | |
| Open-source licenses | A library’s row | A library and its license | |
| Open-source licenses | Back / The phone’s Back | Settings | |
| A library and its license | Back / The phone’s Back | Open-source licenses | Where the list was left |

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
