# The design system

The values and parts the app's look is made of, the rules for using them, and the check that holds them. The design is drawn in the repo, so the system's source is a file in the newest `design/package-v<N>/`; nothing is pulled from anywhere. How a round is drawn is on the [rounds page](rounds.md).

## Where it lives

| What | Where |
|---|---|
| The tokens, the source: every named value | `tokens.css` in the newest design folder, as custom properties on `:root` |
| The one component every board draws, on the tokens | `Phone.dc.html` in the same folder, which links `tokens.css` |
| The values still written out, each with how often | `drift.json` in the same folder; the check allows these and nothing more |
| The check and the score | `node scripts/design_drift.mjs` |
| The app's side | Its build takes `tokens.css` from the newest design folder, as `design-tokens.css` (`app/vite.config.ts`), and `app/src/index.css` and the pictures in `app/src/Phone.tsx` use the same names. What the app still writes out is in `app/drift.json`. `npm run design` runs the check over both, and is part of `npm run verify` |
| The rules, the parts and how it is scored | This page |

A value becomes a token by a decision, drawn in a round. What is left written out, in `drift.json`, is what no round has settled yet.

## The tokens

A token's value is in `tokens.css` and nowhere else. A name says what the token is for, or where it sits in its scale, never its pixels, so a change of value changes no name.

| Token | For |
|---|---|
| `--ground` | The screen behind everything, and a row set into a card |
| `--white` | A card, a field, a sheet; text and icons on the accent, on ink and on a warning |
| `--ink` | Text; a filled step mark; the Stop button |
| `--ink-soft` | A paragraph under a heading, a line that explains |
| `--ink-faint` | A label, a caption, a quiet icon |
| `--line-soft` | A rule between rows inside a card |
| `--line` | A card's border; an empty step mark |
| `--line-strong` | A field's or an outlined button's border; a sheet's handle |
| `--line-dark` | A drawn line in a diagram, and an axis |
| `--accent` | The main action, a selection, a link, focus, a bar that stands out |
| `--accent-ink` | Text and an icon on the accent's tint |
| `--accent-tint` | A note band, an icon's ground, a selection |
| `--warn` | A warning's icon; the destructive action; the heading and the dot while recording; a refused field's border |
| `--warn-ink`, `--warn-ground`, `--warn-line` | An alert: its text, its ground, its border. The ground is also the recording dot's ring and badge |
| `--text-small` | A line under a text: a hint, a caption, a row's detail, a graph's label |
| `--text-body` | Text; a field's value; a second button, a link |
| `--text-heading` | A card's heading; a main button |
| `--text-title` | A screen's title; the check screen's state; a source's name in the results |
| `--text-display` | The first open's headline |
| `--weight-medium`, `--weight-semibold`, `--weight-bold` | A weight; regular is the page's own and is never set |
| `--space-3xs`, `-2xs`, `-xs`, `-sm`, `-md`, `-lg`, `-xl`, `-2xl`, `-3xl`, `-4xl` | A gap, a padding, a margin, smallest to largest. `2xl` is a screen's side and the gap between cards, `3xl` a card's padding, `4xl` a screen's foot |
| `--radius-small` | A mark, a bar, a picture's detail |
| `--radius-control` | A button, a field, a tile, a row, an icon's ground |
| `--radius-card` | A card, a sheet's top, an alert, a note band |
| `--radius-full` | A pill, a circle, a badge, a sheet's handle |

## Rules

| Rule | Why |
|---|---|
| Every color, type size, weight, gap, padding, margin and radius in the app's own screens is a token | A value written out is a second system growing beside the first |
| A type size is multiplied by the text scale where it is used: `calc(var(--text-body) * var(--ts))`. `--ts` is set on the screen's root and is no token | The device's text size scales every size, and a token can't read a value set below `:root` |
| A color on an SVG goes in its `style` (`style="stroke: var(--ink-faint)"`), or the SVG takes `currentColor` | A `fill` or `stroke` attribute can't read a token |
| A value the script hands to a style is a token too: `'1px solid var(--line-strong)'` | The check reads the script's strings as it reads the styles |
| What is not the app's sits between `system:off` and `system:on` marks: the device's keyboard, prompt, browser and mail app, and a board's own furniture | They imitate the device, and follow its look, not ours |
| A value with no token is not drawn. It goes to the maintainer with its options: the nearest token, or a new one | A token is a decision about the look, and a round draws what is decided |
| `drift.json` only shrinks. A round that settles a written-out value moves it onto a token and saves the list again (`--save`); no round adds to it | The list is what is left to decide, not a way round the check |
| A token is added, changed or removed in a round's new folder, never in the one before it | The new round is compared with the one before it |
| Spacing of 0 and a 1px hairline stay as they are | They are no step of a scale |

## The parts

The Phone holds every screen and writes each part's style where it is used; no part is a component of its own yet. What is drawn today:

| Part | Variants drawn | States drawn | Not drawn |
|---|---|---|---|
| Button | Main (accent), Stop (ink), destructive (warn), outlined, pill, text link, text link with an icon, icon | Focus ring; disabled, dimmed | Pressed. The main button comes in two heights and two type sizes |
| Card | One: white, `--line` border, `--radius-card`, `--space-3xl` padding | n/a | Two cards differ in padding alone |
| Field | Text | Default, focused, refused with its message | Disabled |
| Choice | A tile in a row, a row in a list | Selected, focused | Disabled |
| Sheet | The pick, delete, remove | Open, over a scrim | n/a |
| Alert | A warning, a refusal or a failure, with its icon; under a failure, Report it | Report it; with no mail app, the address | n/a |
| Switch | One, its line under it | On, off, focused | Disabled |
| A drive's state | On its row, in a line; on its own screen, a heading with its icon or the turning ring, and a line | Sending with its bar, being read, still being read, waiting, the app too old; on the row also in, can't be read, not read, not sent | n/a |
| Note band | The accent's tint, with an icon | n/a | Its tint is no token |
| Step marks | Five, some filled | n/a | n/a |
| Graph | Bars by speed, standing out or not, a hatched band | n/a | Its quiet bar is no token |
| Tabs | The guide's two | Current | n/a |

## Outside the system

Written out in the Phone, in no token, and not checked: control heights, line heights, icon sizes and their stroke widths, letter spacing, the one shadow, the one animation and its reduced-motion form, the disabled opacity, the scrim. Each is a candidate for a token once a round decides it.

## The check

`node scripts/design_drift.mjs` reads the newest design folder's `tokens.css` and its `Phone.dc.html`, skipping what is marked off, and reports per category how many uses are on a token and how many are written out.

| It fails on | Meaning |
|---|---|
| A value written out that `drift.json` doesn't hold | A new value came in with no token |
| A value written out more often than `drift.json` holds it | An allowed value spread |
| A `var()` that names no token | A token was misspelled, or removed while still used |

Other files are checked against a list of their own: `node scripts/design_drift.mjs --allowed <list.json> <file>...`. `--save` writes the list from what is found; `--json` gives the report as data.

## The score

The check prints the score; no page keeps it, since it changes with every round.

| Measure | How it is read | What moves it |
|---|---|---|
| The score | The share of all uses, over the five categories, that are on a token | Moving a written-out value onto a token |
| A category's share | The same for one category | The same |
| Written out | Each value with its count: what `drift.json` holds | A decision on each: fold it into a token, or name it |
| Close pairs | Two values near enough to be one role or one step: colors by their distance, type sizes a pixel apart, radii two apart. It judges nothing: a ground and the surface on it are close on purpose | A decision that the two are one, or that they are two roles |
| Tokens no file uses | A token left behind | Removing it |

The first set was taken from what was there, so its score starts high by construction. What it shows at the start is in the other rows: how many steps a scale has, which of them are close pairs, and what is still written out.
