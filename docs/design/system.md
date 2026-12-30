# The design system

The values and parts the app's look is made of, the rules for using them, and the check that holds them. Its source is a file in this repository, `design/tokens.css`; nothing is pulled from anywhere. The screens are designed in rounds ([the design loop](../architecture.md#the-design-loop)), and a round reaches the app as these tokens and the screens built from them.

## Where it lives

| What | Where |
|---|---|
| The tokens, the source: every named value | `design/tokens.css`, as custom properties on `:root` |
| The app's side | `app/src/index.css` imports the tokens, and it and the pictures in `app/src/Phone.tsx` use their names |
| The values the app still writes out, each with how often | `app/drift.json`; the check allows these and nothing more |
| The check and the score | `npm run design`, which runs `node scripts/design_drift.mjs`, and is part of `npm run verify` |
| The rules, the parts and how it is scored | This page |

A value becomes a token by a decision, drawn in a round. What is left written out, in `app/drift.json`, is what no round has settled yet.

## The tokens

A token's value is in `design/tokens.css` and nowhere else. A name says what the token is for, or where it sits in its scale, never its pixels, so a change of value changes no name.

There are two themes, and a color has a value in each. The light is the default, and the device's own setting picks the dark; the app has no switch. `data-theme="light"` or `"dark"` on an element forces one for what is in it, so that a page can show both side by side. The dark's values stand twice in the file, for the setting and for the forced theme, since the two can't share a rule: a change to one is made in the other.

| Token | For |
|---|---|
| `--ground` | The screen behind everything; the words on the Stop and the destructive button |
| `--ground-soft` | What is set into a card: a quiet label, the recording on the delete sheet, a picture's floor |
| `--surface` | A card, a field, a sheet, an outlined button, a switch's knob |
| `--scrim` | The shade behind a sheet |
| `--ink` | Text; the Stop button; a chart's line; a filled star |
| `--ink-soft` | A paragraph under a heading, a line that explains |
| `--ink-faint` | A label, a caption, a quiet icon |
| `--line` | A card's or a quiet label's border, a rule inside a card, a bar's track |
| `--line-strong` | A field's or an outlined button's border, a sheet's handle, a switch that is off, a drawn line and an axis |
| `--accent`, `--on-accent` | The main action, a selection, a link, focus; and the words and icons on it |
| `--accent-ink`, `--accent-tint` | A note band, an icon's ground, a selection: its words, and its ground |
| `--warn` | A warning's icon; the destructive action; the heading and the dot while recording; a refused field's border |
| `--warn-ink`, `--warn-ground`, `--warn-line` | An alert: its text, its ground, its border. The ground is also the recording dot's ring and badge |
| `--band-5` to `--band-1` | The bands behind an answer's chart, by its stars, five green to one red |
| `--text-small` | What tells: a paragraph, a list's item, a step, a note, an alert, a hint, a row's detail, a graph's label |
| `--text-body` | What names: a vehicle, a part, a card's heading, a button, a field's value, a choice. The words of the six first screens and of "I understand" too, each alone on its page |
| `--text-title` | A screen's title; the check screen's state |
| `--text-display` | The first open's headline |
| `--weight-medium`, `--weight-semibold` | A weight; regular is the page's own and is never set |
| `--space-3xs`, `-2xs`, `-xs`, `-sm`, `-md`, `-lg`, `-2xl`, `-3xl`, `-4xl` | A gap, a padding, a margin, smallest to largest. `2xl` is a screen's side and the gap between cards, `3xl` a card's padding, `4xl` a screen's top and foot |
| `--space-page-sm` to `--space-page-xl`, `--text-page-display` | The larger steps of the app's website, whose pages take the same tokens. No screen of the app uses one |
| `--radius-small` | A mark, a bar, a picture's detail |
| `--radius-control` | A button, a field, a tile, a row, an icon's ground |
| `--radius-card` | A card, a sheet's top, an alert, a note band |
| `--radius-full` | A pill, a circle, a badge, a sheet's handle |

## Rules

| Rule | Why |
|---|---|
| Every color, type size, weight, gap, padding, margin and radius in the app's own screens is a token | A value written out is a second system growing beside the first |
| A type size is multiplied by `--fs` where it is used, `calc(var(--text-body) * var(--fs))`, and what has to grow with the text, such as a chart's scale, by `--ts`. Both are set on the screen's root and are no tokens | `--ts` is the device's text size. Its web view has put that in every font already, and in nothing else, so on the device `--fs` stays 1; a page that draws the app larger sets both. A token can't read a value set below `:root` |
| A color on an SVG goes in its `style` (`style="stroke: var(--ink-faint)"`), or the SVG takes `currentColor` | A `fill` or `stroke` attribute can't read a token |
| A value the script hands to a style is a token too: `'1px solid var(--line-strong)'` | The check reads the script's strings as it reads the styles |
| A token is added, changed or removed only by a round: its build brings the round's tokens whole into `design/tokens.css` | A token is a decision about the look, and a round draws what is decided |
| `app/drift.json` only shrinks. A build that settles a written-out value moves it onto a token and saves the list again (`--save`); nothing adds to it | The list is what is left to decide, not a way round the check |
| Spacing of 0 and a 1px hairline stay as they are | They are no step of a scale |

## The parts

Each screen writes a part's style where it is used; no part is a component of its own yet. What is drawn today:

| Part | Variants drawn | States drawn | Not drawn |
|---|---|---|---|
| Button | Main (accent), Stop (ink), destructive (warn), outlined, pill, text link, text link with an icon, icon | Focus ring; disabled, dimmed | Pressed. The main button comes in two heights and two type sizes |
| Card | One: `--surface`, `--line` border, `--radius-card`, `--space-3xl` padding | n/a | Two cards differ in padding alone |
| Field | Text; a number box, three in a row for a tire size | Default, focused, missing and marked Required, refused with its message, disabled | n/a |
| Choice | A tile in a row, a row in a list, a checkbox | Selected, focused, missing; a checkbox disabled, ticked or not. On the pick, selecting moves nothing: the border stays 1px, a row's second pixel drawn inside it | A tile disabled |
| Sheet | The pick, Get ready, delete, remove | Open, over a scrim | n/a |
| Alert | A warning, a refusal or a failure, with its icon; under a failure, Report it | Report it; with no mail app, the address | n/a |
| Switch | One, its line under it | On, off, focused | Disabled |
| A drive's state | On its row, in a line; on its own screen, a heading with its icon or the turning ring, and a line | Sending with its bar, being read, still being read, waiting, the app too old; on the row also in, can't be read, not read, not sent | n/a |
| Note band | The accent's tint, with an icon | n/a | n/a |
| Label | Quiet, new, a warning, recommended | n/a | n/a |
| Stars | Five, some filled, on their band | Not checked, in a quiet label | n/a |
| Chart | An answer's line over its five bands, through the drive or by speed, with the road speed under it; a dot for each braking or pull, by how hard it was | Touched, with its value | n/a |
| Progress | The first screens' six bars | Reached, to come | n/a |

## Outside the system

Written out where they are used, in no token, and not checked: control heights, line heights, icon sizes and their stroke widths, letter spacing, the one shadow, the one animation and its reduced-motion form, the disabled opacity, the focus ring. Each is a candidate for a token once a round decides it.

## The check

`npm run design` reads `design/tokens.css` and the app's styles, `app/src/index.css`, `Phone.tsx` and `results.ts`, skipping anything between a `system:off` and the next `system:on` mark, and reports per category how many uses are on a token and how many are written out.

| It fails on | Meaning |
|---|---|
| A value written out that `app/drift.json` doesn't hold | A new value came in with no token |
| A value written out more often than `app/drift.json` holds it | An allowed value spread |
| A `var()` that names no token | A token was misspelled, or removed while still used |

Other files are checked against a list of their own, `node scripts/design_drift.mjs --allowed <list.json> <file>...`, and against other tokens with `--tokens <tokens.css>`, such as a round's while it is drawn. `--save` writes the list from what is found; `--json` gives the report as data.

## The score

The check prints the score; no page keeps it, since it changes with every round.

| Measure | How it is read | What moves it |
|---|---|---|
| The score | The share of all uses, over the five categories, that are on a token | Moving a written-out value onto a token |
| A category's share | The same for one category | The same |
| Written out | Each value with its count: what `app/drift.json` holds | A decision on each: fold it into a token, or name it |
| Close pairs | Two values near enough to be one role or one step: colors by their distance, type sizes a pixel apart, radii two apart. It judges nothing: a ground and the surface on it are close on purpose | A decision that the two are one, or that they are two roles |
| Tokens no file uses | A token left behind | Removing it |

A color's value in the check is the dark theme's, the last in the file, so its close pairs are the dark's.
