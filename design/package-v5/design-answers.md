# Design answers: v5, answering B38 delete-is-delete, B39 keep-switch, B40 waiting-for-the-answer, B42 example-result, B43 privacy-link, B44 location-reason, B45 manual-gearbox, B46 sample-names, B47 no-raw-data and B48 every-error

On v4. The delete sheet, the first launch's two pages, Settings, the way from Stop to the result, the recordings' rows, the check card, the results, with no Share and where they are an example, one step of the guide, and every failure no earlier round drew. No token is added or changed. What decides what is shown is in the Phone's data script, by the names below.

## The answers

| Entry | Answer | Drawn |
|---|---|---|
| B38 | The sheet says "It’s deleted from this device for good." and nothing of copies | B38a, B38b |
| B39 | The page is still "Each drive is sent", now with "That’s how it’s read: without sending there’s no answer." Settings opens with the same said in one line. The switch is "Keep each drive", with one line under it. On: "On: after it’s read, the drive is kept as diagnostics, to improve how drives are read.", and on the first launch also "You can turn this off here or in Settings." Off: "Off: once the drive is read, its recording is deleted from the server. Its result is deleted there once this device has it." The sent list is whole and without its last line; what is never sent stands. Data: `SEND_LEAD`, `keepLine`, `SENT`, `NEVER_SENT` | B39a to B39f |
| B40 | After Stop the Results screen opens at once: Back, the drive's card, then a card saying where the drive has got to. **Sending:** a bar and "42% sent". **Reading:** the turning ring. **Still being read:** "There’s nothing for you to do. Its row in Recordings says when the result is in." **Waiting to send:** it goes by itself when there's a signal, and one cut off starts over. **The app needs updating:** the drives stay on the device and are read after. Under it, a card says what can be done meanwhile, with "Back to Recordings". The result takes the cards' place when it comes. A drive that can't be read has its results' screen with the reason in a sentence: no GPS speed, too short, no vehicle answers; ours to look at is "This drive wasn’t read", and a reason the app doesn't know is said the same way. **On the row**, a label under the date: "Sending, 42%" with a bar, "Being read", "Still being read", "Waiting to send", "Can’t be read: too short" (or "no GPS speed", "no vehicle answers"), "Not read: ours to look at. Tap to send it again.", "Not read: the app needs updating" in the warning's colors, and "The result is in" on the accent's tint until the row is opened. A row that says why a drive wasn't read goes on saying so, opened or not and after the app has been closed, until the drive is read or deleted. Only a tap sends one that is ours to look at again. Data: `percentSent`, `driveHeading`, `driveLine`, `driveMeanwhile`, `rowState`, `UNREADABLE_SHORT`, `unreadableTitle`, `unreadableText` | B40a to B40q |
| B42 | "See an example result" sits under "How to run the test" in the check card, with or without vehicles and recordings. While recording it is away, as the guide's link is. The results, each answer and "How it was read" open as a real drive's do, each with a band at the top: "This is an example, not your vehicle." The drive's card has its name and length and no date. No Delete, no row. Back goes to the check screen. Data: `exampleShown`, `EXAMPLE_NOTE` | B42a to B42k |
| B43 | "Privacy policy", a link with the mark of one that leaves the app, under the two lists on the sending page and in Settings. It opens in the device's browser, drawn as a stand-in; closing it finds the app as it was | B43a to B43d |
| B44 | One page, "Why the app asks for location", with the entry's words in three paragraphs, then "When the device asks, allow it with Precise on.", Agree and Not now. It takes the place of "What the app asks for" at the first launch. At Start it comes after the pick and the guide, right before the device's prompt. After Not now at Start the check screen says "Nothing was recorded: location isn’t allowed. Your speed comes from it, and every result is read against it. To record, tap Start, then Agree." After a refusal or only approximate in the prompt, it says what it said before. Data: `firstLaunchShows`, `locationAsked`, `LOCATION_WORDS`, `LOCATION_REFUSALS`, `startErrorText` | B44a to B44i |
| B45 | The step reads "About 20 s in Drive, foot on the brake. With a manual, skip this step." The next, "Then 20 s in Neutral or Park.", stands. Data: `PARKED_STEPS` | B45a, B45b |
| B46 | The sample vehicles are "2004 Chevy Silverado" and "2016 Nissan Rogue" everywhere: the screens' data, the option lines, the pages' text, the ids and the names in the scripts. At 100% each fits on one line wherever it is shown; at 200% it wraps to two in the vehicles' list and while recording, with nothing cut off | B46a to B46m |
| B47 | Share is gone from the results' top, which holds Back and the title alone: on a drive's results, on one that can't be read and on the example's. The share sheet, the refusal "That recording is already gone from this device." on the results, and B21's page are gone too | B47a to B47d |
| B48 | Each failure is said where the owner was looking, in the alert the app already has: `start` under Start, `stop` under Stop, `list` in the list's place with Try again, `save` above Save and on the remove sheet, `browser` under the link. `open` is a label on the row and "This drive wasn’t sent" on the drive's own screen. `busy` is B40's waiting state with its own line. `screen` and `too-old-device` are pages of their own, the second one plain blocks of text. Report it is a link with a letter beside it, under the sentence; with no mail app the address takes its place. Each sentence is in one place, `ERRORS`, by the entry's names: `text`, and beside it `open.row`, `save.remove` and `screen.recording`. Data: `ERRORS`, `SUPPORT_ADDRESS`, `reportText`, and `driveLine`, `rowState`, `unreadableTitle`, `unreadableText` and `startErrorText`, which take their new words from it | B48a to B48z |

## The errors

Every way the app can fail, those of earlier rounds too. The names in code are the keys of `ERRORS`; the others are named by what happens.

| Failure | Option | Words | Place | The way on |
|---|---|---|---|---|
| Start, then Not now on the location page | B44e, B44i | "Nothing was recorded: location isn’t allowed. Your speed comes from it, and every result is read against it. To record, tap Start, then Agree." | Under Start | Start |
| Start, location refused | B44f, B4g | "Your speed comes from precise location, and every result is read against it, so without it there's nothing to diagnose. Tap Start and allow it, or allow it in the app's settings, under Permissions, Location." | Under Start | Start |
| Start, only approximate location | B44g, B4h | "Your speed comes from precise location, and every result is read against it, so with approximate there's nothing to diagnose. Tap Start and choose Precise, or turn on Use precise location in the app's settings, under Permissions, Location." | Under Start | Start |
| Start, location switched off | B4i | "Location is turned off on this device. Your speed comes from it, so turn it on, then tap Start." | Under Start | Start |
| Start, too little space | B4j, B13g | "The device is too full to record: a drive needs 100 MB free. Free some space, then tap Start." | Under Start | Start |
| Start, no accelerometer | B4k, B13h | "This device has no accelerometer." | Under Start | None on this device; the rest of the app works |
| `start` | B48a, B48p | "The recording couldn’t be started. Tap Start to try again." | Under Start | Start; Report it |
| `stop` | B48b, B48q | "The recording couldn’t be stopped. Tap Stop to try again. It stops by itself at an hour." | Under Stop | Stop; Report it |
| Location switched off mid-drive | B4f, B12c, B13b | "Location is off. Turn it on; the speed comes from GPS." | On the recording's card | Turning it on; the line goes |
| The recording ended early: the app closed or the device shut off | B13a | "Stopped early: the app closed or the device shut off." | Under its row | Its row; Delete |
| The recording ended early: the system stopped it | B13a | "Stopped early by device." | Under its row | Its row; Delete |
| The recording ended early: no space left | B13a | "Stopped early: the device ran out of space." | Under its row | Its row; Delete |
| The recording ended early: another error | B13a | "Stopped early by an error." | Under its row | Its row; Delete |
| `list` | B48c, B48r | "Your recordings couldn’t be shown. They’re still on this device." | In the list's place | Try again; Report it |
| No signal to send a drive | B40d, B40j | Its screen: "Waiting to send", "The drive goes by itself when there’s a signal. One that was cut off starts over." Its row: "Waiting to send" | The drive's own screen; its row | None needed; Back to Recordings |
| `busy` | B48f, B48u | Its screen: "Waiting to send", "The server isn’t taking drives right now. The drive goes by itself later." Its row: "Waiting to send" | The drive's own screen; its row | None needed; Back to Recordings |
| `open` | B48d, B48e, B48s, B48t | Its row: "Not sent: the recording couldn’t be opened. Tap to try again." Its screen: "This drive wasn’t sent", "The recording couldn’t be opened. To try again, tap its row in Recordings." | Its row; the drive's own screen | Its row; Delete; Report it, on the screen |
| The app too old for the server | B40e, B40k, B40n | Its screen: "The app needs updating", "This version is too old for drives to be read. They stay on this device and are read after the update." Its row: "Not read: the app needs updating" | The drive's own screen; its row | The update; Back to Recordings |
| Can't be read: too short | B40f, B40k | Its screen: "This drive can’t be read", "Too short to read: there isn’t enough driving in it." Its row: "Can’t be read: too short" | The drive's own screen; its row | Back; Delete |
| Can't be read: no GPS speed | B40g, B40k | Its screen: "This drive can’t be read", "No GPS speed in this recording, and no steady stretch to read without it." Its row: "Can’t be read: no GPS speed" | The drive's own screen; its row | Back; Delete |
| Can't be read: no vehicle answers | B40h, B40k | Its screen: "This drive can’t be read", "The recording holds no answers about its vehicle, so there’s nothing to read it against." Its row: "Can’t be read: no vehicle answers" | The drive's own screen; its row | Back; Delete |
| Ours to look at | B40i, B40k, B40o | Its screen: "This drive wasn’t read", "Something went wrong on our side, and it’s ours to look at. The recording stays on this device. To send it again, tap its row in Recordings." Its row: "Not read: ours to look at. Tap to send it again." | The drive's own screen; its row | Its row; Delete |
| A delete that fails | B3d | "Couldn't delete the recording." | At the top of the list | Delete again |
| A delete of one already gone | B3e | "That recording is already gone from this device." | At the top of the list | None needed; its row is gone |
| Save with no name | B1g, B13c, B13d, B15b, B15e | None: the box is marked, and its line stays | The Name field, brought into view | Save; Cancel |
| Save with a name used twice | B1h | "There is already a vehicle named …", with the name in full | Under the Name field | Save; Cancel |
| Save with a tire size that isn't one | B1i, B15c | "Copy the size from the tire’s sidewall, as 225/65R17 or 33x12.50R15." | Under the Tire size field | Save; Cancel |
| Save with an axle ratio out of range | B1j, B15f | "An axle ratio is a number from 1.6 to 6.5, such as 3.73; leave it empty if you don’t know it." | Under the Axle ratio field | Save; Cancel |
| Save with a cylinder count out of range | B1k, B15d | "The cylinder count is a whole number from 1 to 16; leave it empty for an electric motor." | Under the Cylinders field | Save; Cancel |
| `save` | B48g, B48v | "The vehicle couldn’t be saved: the device is out of space. Free some space, then tap Save." | Above Save | Save; Cancel |
| `save`, on removing | B48h, B48w | "The vehicle couldn’t be removed. Try again." | On the remove sheet, above Remove it | Remove it; Keep it |
| `browser` | B48i, B48j, B48x | "No browser opened it. The policy is at buttometer.ouspenski.com/privacy." | Under the link | The page as it was |
| Report it with no mail app | B48o, B48p | "apps@ouspenski.com" | In Report it's place | The address itself |
| `screen` | B48k, B48l, B48y | "Something went wrong.", and with a recording under way "The recording goes on." | A page of its own | Reload; Report it |
| `too-old-device` | B48m, B48z | "This device can’t show the app yet. Update Android System WebView in the store, then open the app again." | A page of its own | The update, then the app opened again |

## The options

| Page | Options |
|---|---|
| `B38-DeleteIsDelete.dc.html` | B38a the delete sheet · B38b 200% |
| `B39-KeepSwitch.dc.html` | B39a the first launch, on · B39b off · B39c Settings, on · B39d off · B39e 200%: the first launch, on · B39f 200%: Settings, off |
| `B40-WaitingForTheAnswer.dc.html` | B40a sending · B40b being read · B40c still being read · B40d waiting for a signal · B40e the app too old · B40f too short · B40g no GPS speed · B40h no vehicle answers · B40i ours to look at · B40j the list, on its way and come back · B40k the list, not read, after the app was closed too · B40l another recording under way meanwhile · B40m 200%: sending · B40n 200%: too old · B40o 200%: ours to look at · B40p 200%: the list, on its way · B40q 200%: the list, not read |
| `B42-ExampleResult.dc.html` | B42a the way in with nothing saved · B42b with both · B42c while recording: away · B42d the results · B42e an answer, against time · B42f against speed · B42g How it was read · B42h 200%: the way in · B42i 200%: the results · B42j 200%: an answer · B42k 200%: How it was read |
| `B43-PrivacyLink.dc.html` | B43a the first launch · B43b Settings · B43c the device's browser · B43d 200%: Settings |
| `B44-LocationReason.dc.html` | B44a the first launch · B44b Agree: the prompt · B44c at Start · B44d Agree at Start · B44e Not now at Start · B44f refused in the prompt · B44g only approximate · B44h 200%: the page · B44i 200%: Not now at Start |
| `B45-ManualGearbox.dc.html` | B45a the guide's second page · B45b 200% |
| `B46-SampleNames.dc.html` | B46a the recordings · B46b recording · B46c the vehicles · B46d Start's pick · B46e the vehicle's form · B46f Remove · B46g a drive's results · B46h Delete · B46i 200%: the recordings · B46j 200%: recording · B46k 200%: the vehicles · B46l 200%: Start's pick · B46m 200%: Remove |
| `B47-NoRawData.dc.html` | B47a a drive's results · B47b one that can't be read · B47c the example's · B47d 200%: a drive's results |
| `B48-EveryError.dc.html` | B48a start · B48b stop · B48c list · B48d open, on the row · B48e open, on the drive's screen · B48f busy · B48g save · B48h the remove sheet · B48i browser, first launch · B48j browser, Settings · B48k screen · B48l screen, recording · B48m too-old-device · B48n Report it: the mail app · B48o the address, no mail app · at 200%: B48p start with the address · B48q stop · B48r list · B48s open, on the row · B48t open, on the drive's screen · B48u busy · B48v save · B48w the remove sheet · B48x browser · B48y screen, recording · B48z too-old-device |
| Every earlier page but B21 | Its options as before, drawn in this round's Phone |

## Files changed

| File | Change |
|---|---|
| `Phone.dc.html` | The answers above, and the sample names. A view has `keep` where it had `sending`, `drive` for a drive on its way, `example`, the screen `location`, the sheet `browser`, `sheet` no longer takes `share`, `shareGone` is gone, and `startError` takes `notNow`, `denied` or `approximate` by name. A recording may carry `drive`, its state. For B48: the screens `broken` and `too-old-device`, the sheet `mail` with `reporting` and `appVersion`, `startError` also `start`, `stopFailed`, `listFailed`, `removeFailed`, `browserFailed` and `noMail`; the form's `saveFailed`; a drive's state `open`, and `busy` beside `waiting`. The form's values are handed over as `typed`: see "A defect fixed" below |
| `Prototype.dc.html` | The location page before each prompt; the switch; the link and the browser; the example; every drive on its way moving by itself, on screen or not. On its right, new: "Not asked yet", The signal, The reading, two more ways a drive reads, and "Closed, then opened again". Share, its sheet, its refusal and the choice of whether its file is there are gone. For B48: "Isn’t taking drives now", What fails, A mail app, "A screen fails to draw" and "Opened on a web view too old". What fails goes on failing until Nothing is chosen |
| `B38-DeleteIsDelete`, `B39-KeepSwitch`, `B40-WaitingForTheAnswer`, `B42-ExampleResult`, `B43-PrivacyLink`, `B44-LocationReason`, `B45-ManualGearbox`, `B46-SampleNames`, `B47-NoRawData`, `B48-EveryError` (each `.dc.html`) | New: each entry's options |
| `B1-Vehicles`, `B2-Start`, `B4-Check`, `B6-Words`, `B9-Vehicles`, `B11-Vehicle`, `B12-Recordings`, `B27-TypeScale`, `B29-OneTint`, `B32-SpotAsked`, `B34-AnswerStars`, `Load-TooMuchData` (each `.dc.html`) | The sample names. `Load-TooMuchData` also its size. `B1-Vehicles`: the name used twice, B1h, is the sample's own in small letters |
| `B3-Delete`, `B5-TextSize`, `B13-StopWords`, `B28-RadiusScale`, `B37-RoadTestGuide` (each `.dc.html`) | The sample names, and the page's size as it now measures |
| `B19-RoadTest`, `B25-ThreeStops`, `B26-HighwayStretch` (each `.dc.html`) | The page's size |
| `B21-Share.dc.html` | Gone |
| `B17-FirstLaunch`, `B20-Results`, `B36-FirstLaunchSending` (each `.dc.html`) | The lines this round overturns: Agree for Continue, a drive sent to be read, and the switch that no longer stops sending. B20 also the sample names, and no word of Share; B36 its options' `keep`, and its size |
| `canvas.json` | The new pages first, B21's page gone, the changed heights, the title |
| `design-answers.md` | This page |

## The paths

Each as taps in the Prototype, from "Start over with" on its right. A state on the right is named in brackets.

| Path | Taps |
|---|---|
| The first launch (B44, B39), changed | The first launch → Agree → While using the app → Each drive is sent → Keep each drive: off, then on → Continue → the check screen |
| The first launch, not now (B44), new | The first launch → Not now → Each drive is sent → Continue → the check screen |
| The privacy policy (B43), new | The first launch → Not now → Privacy policy → the browser → Close → the same page. And: the gear (Settings) → Privacy policy → Close → Settings → Back |
| The switch in Settings (B39), changed | Settings → Keep each drive: off → Back → Settings: still off |
| The example (B42), new | No vehicles, no recordings → See an example result → Driveshaft balance → Speed → Back → How it was read → Back → Back → the check screen. The same from Two vehicles, five recordings |
| Not now at Start (B44), new | Two vehicles, five recordings → [Not asked yet] → Start → 2016 Nissan Rogue → Floor → Start → the guide (the first Start only) → Next → Start → Why the app asks for location → Not now → the check screen, "Nothing was recorded" |
| Refused, approximate, then allowed at Start (B44), changed | Start → Start → Agree → Don’t allow → the check screen says why. Again with Approximate → While using the app → it says why. Again with Precise → recording |
| The manual's words (B45) | How to run the test → The road test → Done |
| Stop to the result (B40), changed | Stop → Sending the drive → Reading the drive → Results → Back |
| No signal (B40), new | [The signal: None] → Stop → Waiting to send → Back to Recordings: "Waiting to send" → an older row → its results → Back → [Good] → the row sends → [Closed, then opened again] → it starts over → "The result is in" → the row → Results → Back: the label is gone |
| Cut off while sending (B40), new | [Weak] → Stop → Sending → [None] → Waiting to send → [Good] → Sending, from the start |
| Still being read (B40), new | [Takes longer than the tries] → Stop → Still being read → Back to Recordings → [Answers in time] → "The result is in" |
| The app too old (B40), new | [The app is too old for it] → Stop → The app needs updating → Back → the row says so → the row → the same screen → Back → [Answers in time], as after an update → "The result is in" |
| Can't be read (B40), changed | [The next drive reads as] No GPS speed, Too short, No vehicle answers, each: Stop → the reason → Back → the row says it → [Closed, then opened again] → it still says it → the row → the reason → Back: it still says it → Delete → Delete it → the row is gone |
| Ours to look at (B40), new | [Ours to look at] → Stop → This drive wasn’t read → Back → the row: "Tap to send it again." → [Closed, then opened again] → it still says it, and nothing is sent → [All at five stars] → the row → Sending the drive → Results → Back: the label is gone |
| The results (B47), changed | An older row → Results, with no Share → Back. The same from See an example result |
| Another recording meanwhile (B40), new | Stop → Back to Recordings → Start → recording, with the first drive's row moving to "The result is in" → an older row → its results → Back → still recording → Stop |
| `start` (B48), new | [Starting] → Start → the sentence under Start → Report it → the mail app → Close → [Nothing] → Start → recording, the sentence gone |
| Report it with no mail app (B48), new | [Starting] → Start → [A mail app: None] → Report it → the address in its place |
| `stop` (B48), new | [Stopping] → Stop → the sentence under Stop, the recording going on → Report it → Send → [Nothing] → Stop → Sending the drive. Again, and left to [Reach the limit]: the sentence goes, and the row says the limit |
| `list` (B48), new | [Listing the recordings] → the sentence in the list's place → Try again: it stays → Report it → Close → [Nothing] → Try again → the rows |
| `open` (B48), new | [Opening a recording to send it] → Stop → This drive wasn’t sent → Report it → Close → Back → the row says it → [Closed, then opened again], [Nothing] → it still says it, and nothing is sent → [Opening a recording to send it] → the row → the same screen → Back → [Nothing] → the row → Sending the drive → its result. Again, then Delete → Delete it → the row is gone |
| `busy` (B48), new | [Isn’t taking drives now] → Stop → Waiting to send, the server's line → Back to Recordings: "Waiting to send" → [Answers in time] → "The result is in" |
| `save` (B48), new | [Saving or removing a vehicle] → Vehicles → 2016 Nissan Rogue → Save → the sentence above Save, the answers still there → [Nothing] → Save → the vehicles. Again, then Cancel → the vehicles |
| `save`, on removing (B48), new | [Saving or removing a vehicle] → Remove → Remove it → the sentence on the sheet → Keep it. Again, then [Nothing] → Remove it → the vehicle is gone |
| `browser` (B48), new | [Opening a browser] → Settings → Privacy policy → the sentence under the link → Back → Settings: gone. Again, then [Nothing] → Privacy policy → the browser → Close: gone. On the first launch: the sentence → Continue → the check screen |
| `screen` (B48), new | [A screen fails to draw] → Report it → Close → Reload → the check screen. With a recording under way: "The recording goes on." → Reload → still recording |
| `too-old-device` (B48), new | [Opened on a web view too old] → the page → [Closed, then opened again], as after the update → the check screen |
| Delete (B38), changed | Delete on a row → the sheet → Keep it |
| The vehicle's form (B46) | Vehicles → 2004 Chevy Silverado → the form with its answers → Cancel → Back |

## Checked, and how

| Check | How | Result |
|---|---|---|
| The drift check (step 6a) | `node scripts/design_drift.mjs` | Passes. Nothing written out but the scrim and 52 px, as in v4 |
| Each option rendered (step 7) | Every page loaded, each phone's text and elements read in the DOM: no script error; no "…", "undefined", "null", "NaN", "{{", "[object", "phone" or "Share", and "Android" only in `too-old-device`'s sentence; nothing outside its frame; no text clipped | All pass, the earlier pages included |
| The new options looked at | Each new page seen rendered, and the text of each state read | As the answers say |
| Each path (step 8) | Walked in the Prototype by script, tapping by label and reading the phone's text after each tap; sending, the results, the check screen and the example again at 200% | Each tap leads where the row says, and back |
| The diff | `git diff --no-index --stat design/package-v4 design/package-v5` | Lists the files above, and no other |

## A defect fixed

In v4 the vehicle's form draws its four fields empty whatever the vehicle: the form's answers and the opened answer are handed to the screen under one name, `ans`, and the second wins. B46 asks to look at each screen that shows a vehicle's name, and this one couldn't show it. The form's are now `typed`. Nothing else of the form changes, and the earlier pages with a form show their values again.

## Open: drawn, not decided

| What | Drawn as |
|---|---|
| B39: the switch's name | "Keep each drive" |
| B40: the way out to an update | Words only. Whether a button opens the store isn't in the rule |
| B40: the reading's "nothing to tap" | Gone: the owner can go back at any moment, and the result waits on its row |
| B48: Report it for `open` | On the drive's own screen, not on the row, which already holds a tap of its own and Delete. A tap on the row that fails again leads to that screen |
| B48: `open` on the drive's own screen | The entry leaves the sentence open: "The recording couldn’t be opened. To try again, tap its row in Recordings." under "This drive wasn’t sent" |
| B48: `busy` keeps the waiting state's icon | The crossed-out signal, since the two states differ only in their line. It says what the line no longer does: an icon for both, or a clock for `busy`, would settle it |
| B48: `save`'s reason | The sentence always gives the lack of space, so it is wrong for a save that fails for another reason |
| B48: Try again in the list's place | An outlined button, since Start stays the main one |
| B48: Report it's message | The failure's name, then "Vibration Buttometer 1.0", the version a sample |
| B48: `too-old-device` on an old web view | Drawn as plain blocks, with no flex and no grid. Its tokens are custom properties, which such a web view may not know, so the build has to give this page its values plainly |
| B42: the example's drive | Driveshaft balance at one star, the wheels and the U-joints at four, the rest at five, 45 minutes. Made-up numbers; the app carries the real drive's |
| B42: the example's date | None is shown |
| B42: while recording | The way in is away |
| B43: the first launch | One link, on the page about what is sent. The location page has none |
| B44: where location is switched off on the device | No page: the device isn't asked, and the check screen says what it said before |
| B44: "Without it, Start can’t record." | v4's line is gone from the first launch, since the entry gives the page's words. Start says it when it happens |

## Seen on the way, not changed

| What | Where |
|---|---|
| Earlier pages' captions still describe the rounds they were drawn in, such as v3's results and a 30-minute limit. Only the lines this round overturns are corrected | B4, B19, B20, B22, B25, B26 and others |
| At 200% "Fans and accessories" breaks inside its last word, as in v4: its stars stay beside it instead of going under | The results, B34h and B47d |
| At 200% the icons keep their size, as before | Every screen |
| Once the device has stopped asking, after repeated refusals, Agree brings no prompt. The words on the check screen then point to the app's settings; the Prototype always asks | Start, location refused |
