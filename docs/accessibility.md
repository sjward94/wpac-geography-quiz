# Accessibility and small screens

How the app stays usable on small phones, with larger text, for colourblind users and with screen readers. Checked with axe-core and a tap-target scan at 360×640 in light and dark themes (v1.20.0: no axe violations on the onboarding, menu, quiz, study, progress, settings and session screens).

## Map colours (colourblind-safe)
Colour is never the only cue. `map/styles.js` `STATE_STYLES`:

| State | Outline | Fill |
|---|---|---|
| Idle | thin yellow, solid | faint yellow |
| Target (the one asked about) | **white, dashed** | amber |
| Correct | **thick teal, solid** | teal |
| Wrong pick | **pink, dotted** | vermillion |
| Study selection | white, solid | yellow |
| Idle seabed feature (`SEABED_IDLE`) | thin sky blue, **dashed** | faint sky blue |

Base markers use a **shape per operator** (US triangle, China square, Russia diamond, North Korea orange ring, allied/other solid circle) and the same solid/dotted/dashed outline rules. Capitals are gold stars and ports dark dots with a white rim (`markerKind` in `map/MapView.js`); their states show as a white (target/selected), teal (right) or pink (wrong) glow and a 30% size-up. The feedback line always says in words whether an answer was right. In **Name it**, a wrong pick is drawn too (pink dotted outline) with a **"Your pick: …"** label in a dotted pink box below it, next to the answer's plain label, and the map fits both (`RoundController.revealChoice`, `MapView.addLabel`/`fitAll`). Hues follow the Okabe-Ito palette, lightened for the dark sea.

## Screen readers
- A hidden page heading (`h1`) on every screen; each screen's title is an `h2`, sections `h3`.
- The map region is labelled; the panel handle is a labelled `separator`; quiz feedback and live results use `aria-live`.
- Every screen except the menu has a visible-text **Menu** button above the panel (36 px tall, at least 44 px wide, home icon hidden from screen readers). After it is used, focus moves to the panel so keyboard and screen-reader users are not left on a hidden button.
- Onboarding cards are labelled "Step N of 3"; medals and rank insignia carry text labels ("Strait master: Bronze earned...", "Seaman Recruit: no insignia").
- Known gap: **Find it** (map) questions need a tap on the map. Screen-reader users should use **Name it**, **Type it** or **Cards**, which work fully from the panel.

## Phone layout (v1.47.0)
- Screens that don't use the map (menu, progress, results, settings, lists, leaderboard...) take the whole screen on phones; the map comes back for rounds, Study, Cards, the first-run tips and picking an area (`ui/MapScreen.js`). While hidden, the map is `inert` and `aria-hidden`, so keyboard and screen-reader users can't land on it.
- Modes not open yet show a padlock icon; the mode's accessible name says "practice only for now".

## Keyboard (v1.52.0)
- In rounds, 1 to 4 pick that answer, H asks for a hint and Enter goes to the next question once answered (never skips an unanswered one). Keys are ignored while typing in a text box (`QuizView.handleKey`, wired in `App`). A one-line key hint shows only with a mouse or trackpad (`.keys-hint`, `(hover: hover) and (pointer: fine)`). Study keeps its arrow keys.

## Tap targets and text size
- Buttons are at least 44 px tall (small secondary buttons 36 px); inputs 44 px; selects 40 px; map zoom buttons 40 px; inline links get a taller invisible tap area.
- Works in both orientations (WCAG 1.3.4). Phones held sideways get the side-by-side layout, so the map is not squeezed to a strip, and the map legend starts folded on short screens so it does not cover the zoom buttons.
- **Larger text** (Settings & help) scales the whole panel; the map credit stays 10 px so it never covers the Legend. Checked at 360 px wide with no sideways scrolling.
- Light-theme accent and dark-theme error colours meet 4.5:1 contrast.

## Simplifications in v1.20.0
- First-run walkthrough cut to 3 plain cards, ending in **Start here** (5 easy Name it questions). The menu shows a **New here? Start here** card until the first answer.
- Custom round no longer repeats Mode and Level: it uses the switches above it and only adds topics, area, length and timer. The redundant "Bases only" button is gone (use the Naval bases round).
- Dead end fixed: a missing group session now offers a Menu button.
