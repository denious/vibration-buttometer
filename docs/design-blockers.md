# Design blockers

What the app needs on screen that the newest design doesn't draw. Every entry is deferred: the part is left out, or the code does exactly what "Built for now" says, until a round answers it. An entry is deleted once a round answers it and the code follows; git keeps the history. Numbers are never reused, and the slug after the number is what code comments point to.

A design session answers the open entries as a round, as [design/rounds.md](design/rounds.md) says, and the builder builds it. An entry goes out with its rule decided by the maintainer. Like this page, a round's `design-answers.md` holds the current round only.

An entry, under Open blockers, takes the next number:

```
### B<number> <slug> · <the need in a line>

- **App:** what the app does, the rule already decided, in every case.
- **Design today:** what the newest design draws, and where (the file, the option).
- **Built for now:** exactly what the code does until a round answers this. "As drawn" where nothing is built.
- **Needed:** what the design is asked to draw, every state named.
```

Last round: **v5**, every drive sent and shown on its way, the example, the page before the location prompt, and every way the app can fail, built in app 0.10.

## Context for the design (read first)

> Vibration Buttometer is a free Android phone app that finds where a vehicle's shake comes from. The driver answers a few questions about the vehicle, lays the phone flat where it will ride, presses Start while parked, drives a road test with the screen off and no touch while moving, parks, and presses Stop. The app records the phone's accelerometer at its full rate with GPS speed beside it into one file per drive, and each drive is read into answers an owner can act on, such as wheel and tire balance or the U-joints, each rated in stars. Each drive is sent to a server to be read, and its answer comes back to the app. Round v1 drew the vehicles, Start's pick, the recordings list and the check screen. Round v2 added the first launch, the guide before Start (where the device goes and the road test), the results of a drive, and Share.
>
> **Who and where.** An owner or a mechanic, in a parked vehicle, holding the phone in one hand. Every screen before Start is read up close; nothing is used while moving. The phone is a Pixel 9 for now, Android only; the screens are drawn at its screen size in CSS pixels.
>
> **Ground rules.** The rules in the entries are decided; the look, the layout and the motion are yours, and round v1 set the app's look: keep it, plain and calm, a tool that says what it knows and what it doesn't. No text of ours is cut off or ends in "…"; a name the app doesn't choose (a vehicle's, a file's) wraps. A screen says each thing once. Every popup is a state of `Prototype.dc.html` with its ways out wired, so no screen is a dead end.
>
> **Words.** The app is for people who work on vehicles, mechanics first. Use the shop's words, given in the entries, and never explain a term the user already owns: a mechanic knows what a CVT or 4WD is. Spell a short form out only where the screen has room, never with an explanation attached. The app never names Android, and calls the phone "device", in every text of ours. No reassurance or scorekeeping ("the drive still counts"): say what happened, plainly.
>
> **Errors.** Each way the app can fail is a state of the design like any screen: its words, its place, and its way out, as an option and as a path in the Prototype. The words say what happened and what to do next, where the owner was looking, and go once it is over. A failure the owner can do nothing about, and loses nothing by, isn't shown. None is said twice, and none ends in a dead end.
>
> **Answers.** Keep `design-answers.md` to this round, headed with its version and the entries it answers, and list every path an answer changes as the taps that walk it in the Prototype.

## Open blockers

### B41 vehicle-from-vin · The vehicle filled in from its VIN, and every answer double-checked

It goes in a round when the work it draws is taken up.

- **App:** The VIN is optional. What it gives fills in the vehicle's name from the year, make and model, the cylinders, and the drive where it is known; each stays the owner's to change, and the drive is confirmed every time. The axle ratio, with rear- or four-wheel drive, offers the ratios known for that model as choices beside "Don't know" and typing one. With all-wheel drive it carries a note: "Leave this empty unless you know the rear differential's ratio. The axle ratio on most spec sheets is the transmission's, and it won't work here." The tire size is typed from the sidewall. Before Save the form asks the owner to double-check every number and selection, filled in or typed, the axle ratio most of all. With no VIN, no match or no signal, the form is filled in by hand as now. When a drive's answer comes back with another axle ratio than the one given, the results say both, and that the drive's was used: "You entered 3.73, but the drive reads 4.13." When the drive couldn't check the ratio, that is no fault and no warning.
- **Design today:** The vehicle's form, every answer given by hand, with no VIN and nothing asking for a second look. The results' "How it was read" gives the axle ratio and whether it was entered or read, never both numbers.
- **Built for now:** As drawn.
- **Needed:** The form with the VIN, empty, being looked up, found, not found and with no signal; what it filled in told apart from what the owner typed; the axle ratio's choices, its "Don't know" and the all-wheel-drive note; the ask to double-check; and on the results, the message that the drive read another ratio, with the way to the vehicle's form to correct it.

### B49 first-open · The app opens on what it does

- **App:** The first open is one page about what the app does for the owner: it finds which part shakes the vehicle, from one drive, and rates each part, worst first. It says in a few steps how that goes: fix the device in place, drive, park, read the answers. From it the owner can open the example result, or go on to the check screen. It asks for nothing, and says nothing about location, sending or keeping. It shows until the owner goes on, and never again. The page on why the app asks for location comes only at Start, right before the device's own prompt, and is a short notice: that the app collects location data, the road speed, from Start to Stop and with the screen off too; what for; that it is sent with the drive and kept unless that is turned off in Settings; and that the position is never saved or sent. Settings holds the switch for keeping each drive, with its one line, and a plain link to the privacy policy, last on the page. What is and isn't sent, item by item, is in the policy and on no screen.
- **Design today:** Two pages at the first open, before anything says what the app does: why it asks for location, then what is sent, with the switch, both lists and the privacy policy's link. The same location page at Start, and the same lists and switch in Settings.
- **Built for now:** As drawn.
- **Needed:** The opening page, with its ways to the example and to the check screen, and back from the example; the location page at Start as a short notice, read at a glance while parked; Settings without its two lists; and the paths from the first open to the first recording, with location allowed, refused, and "Not now".

The next number is B50.
