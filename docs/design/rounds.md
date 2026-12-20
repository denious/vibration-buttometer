# Drawing a design round

The design is HTML and CSS in the repo: the newest `design/package-v<N>/` is the spec the app's screens are built to. A round answers the open entries on the [design blockers](../design-blockers.md) page. It is drawn in a new folder by a session that only designs, and built by another, the builder ([architecture § The design loop](../architecture.md#the-design-loop)).

Read first: the blockers page, its context block, then the open entries.

| Step | Do | Done when |
|---|---|---|
| 0 First round | Only before round v1: the format's guide, `format.md`, and its runtime, `support.js`, taken whole from a Design canvas (the Artifact tool's Design type), the guide into `docs/design/` and the runtime into the folder; and a way to serve the folder locally so its pages render in the browser. Neither belongs to this repository, so git leaves both out: after a fresh clone, take them again the same way to see the pages drawn. The build and the checks need neither. The screens' size is the Pixel's screen in CSS pixels, read off the phone: `npm run phone -- eval "[innerWidth, innerHeight]"` | The folder's pages render locally, at the phone's size |
| 1 Version | The blockers page's "Last round" line has the version before this one. A new round takes the next whole number (v1, v2); a round that answers gaps in the last one is a point release (v1.1) | You know `<N>` and which entries to answer |
| 2 Copy | Copy the newest `design/package-v<old>/` to `design/package-v<N>/`, its `tokens.css` and `drift.json` with it. The old folder stays as it is while the new round is drawn and built, to compare with; the commit that brings the build takes it out, so the repository holds the newest round alone | The new folder exists and nothing else changed |
| 3 Draw | Answer each entry in the screens' `.dc.html` files, in the tokens of `tokens.css` and no value written out ([the design system](system.md)). Only what the entries ask: everything else stands. Every case an entry names, each state named. What decides what is shown goes in a data script as a named function, where the app can port it and test it; the screen only draws | Each "Needed" is drawn |
| 4 Options | The round's page shows each state as one option, lettered from `a`, each labeled with what it shows in one short line | Every answer has at least one option |
| 5 Flows | `Prototype.dc.html` holds every screen, popup and error as a state, with its ways out wired | No state is a dead end |
| 6 Answers | `design-answers.md` for this round only: the version and the entries in its heading; each answer and where it is drawn (option ids, files); the files changed; each path the answers change, as the taps that walk it in the Prototype; "The errors", every failure the app has, with its option, words, place and way on | Each line holds against the diff of the two folders |
| 6a Check | `node scripts/design_drift.mjs` over the new folder | It passes: nothing written out beyond `drift.json`, which only shrinks |
| 7 Look | Open each option rendered and read it by page text and the DOM rather than pictures: no error in a card, no part missing, no text cut off or said twice | Each option seen rendered |
| 8 Walk | Walk each path the answers list in the Prototype, by page text and the DOM: each tap leads where the answer says, and back | Each path walked, or what failed |
| 9 Hand over | Report to the builder: the version; each answer in a line; the options; the files changed; the paths changed; what was checked and how; anything not done | The build can start from the report and the folder alone |

## Rules

| Rule | Why |
|---|---|
| An entry's rule is decided before the round starts: its "App" line says what the app does. A round draws how it looks, never what the app does | A design that decides a mechanic can't be checked against one |
| An error is drawn like a screen: its words, its place and its way on, as an option and as a path. A failure the code gains with no drawing is an entry, like any other need | An error left to the code ends up as one sentence for everything, in the wrong place, with no way out |
| Where an entry's rule and its examples disagree, the rule wins, and the hand-over says so | The examples are worked out by hand and can be wrong |
| Where the procedure gives no way to do a step, stop and say so in the hand-over. No new mechanism outside the entries | A workaround nobody asked for is the next round's surprise |
| Only the entries on the page are answered. A defect seen on the way goes in the hand-over, not fixed | The build compares the round with the last one; an unasked change reads as a slip |
| `git diff --no-index --stat design/package-v<old> design/package-v<N>` lists exactly the files the answers name | It is the round's own check, and the build's first read |
| Every word is in American English spelling: color, center, gray, labeled, canceled, -ize. In the screens' text, the option lines, the data scripts' names and comments, `tokens.css` and `design-answers.md` alike | The build ports a round's words, names and functions as they are; a British spelling drawn is one built |
| The session that draws a round doesn't build it. It writes nothing outside its new folder (and, in round v1, `docs/design/format.md`), touches no code, docs or phone, and commits nothing | A design drawn to match the code it is about to write isn't a design |
| The builder, the session that wrote the round's entries, starts the design session itself, without asking, once the entries' rules are decided: a fresh session sharing the checkout. While the round is drawn, the builder builds the logic the entries decide (no pixels: the data, the recorder), then the screens from the hand-over | Every round runs this way, so asking each time only stops the work. The design session and its brief are the maintainer's to see and stop in the app |
| The app takes the round's tokens from the newest folder as it builds, and its styles use the same names. The build runs `npm run design`, which holds the round's Phone to its `drift.json` and the app's styles to `app/drift.json` | One source for every value, and a value written out in the app fails the gate |
| The round and its build land together, committed on the maintainer's word. A gap the build finds goes back to the design session as a point release, without waiting where the rule is settled | The round is reviewed with its build, on the phone |
