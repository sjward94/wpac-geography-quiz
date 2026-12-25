# Place notes (memory aids)

Extra context per place to help people remember it: how to say it, what the name means, one "did you know" fact, why it matters, and a memory tip.

## Where they show

| Screen | Say it, fact, memory tip | Name means, Did you know, Why it matters |
|---|---|---|
| After a quiz answer | shown | folded under "More about this place" (tap to open) |
| Study, Cards (back) | shown | shown open |

The fold keeps the answer screen short during a round.

## File: `app/data/place-notes.json`

```json
{ "notes": { "<location id>": { "say": "...", "origin": "...", "trivia": "...", "why": "...", "tip": "..." } } }
```

| Field | Shown as | Guide |
|---|---|---|
| `say` | Say it | Simple English respelling, stressed syllable in capitals: `lah pay-ROOZ`. No IPA. |
| `origin` | Name means | Where the name comes from. Leave out when no reliable source explains it; mark folk etymologies with "said to". |
| `trivia` | Did you know | One memorable fact, 25 words or fewer, not a repeat of the bank's `fact`. |
| `why` | Why it matters | Why the place matters to naval operations. Public, unclassified, general. Used only when the bank has no `significance`. |
| `tip` | Memory tip | Used only when the bank has no `mnemonic`. |

Every field is optional. Keys other than `notes` (such as `_about`) are ignored.

## Why a separate file

The question bank owns `locations.geojson` and rebuilds overwrite it. Keeping notes in their own file means a bank rebuild never wipes them. The bank's own `significance` and `mnemonic` win over a note's `why` and `tip`, so the bank spreadsheet stays the place to edit those.

## Loading and checks

```mermaid
flowchart LR
  A[locations.geojson] --> R[LocationRepository.fromGeoJSON]
  N[place-notes.json] --> P[placeNotes.readNotes] --> R
  R --> L[Location: pronunciation, nameOrigin, trivia, significance, mnemonic]
  L --> D[ui/placeDetails]
```

- `app/js/data/placeNotes.js` validates each note. A bad note, or a note for an id that is not in the bank, is skipped with a console warning.
- `npm run check:data` fails on those warnings and prints how many places have each field.
- The app still works if the file is missing.

## Coverage (v1.38.0)

All 382 places have Say it and Why it matters; 377 have Did you know; 272 have Name means (left out where no reliable source explains the name); memory tips stay on the 75 easily confused places.

## Sources

Written from public sources (mainly Wikipedia and the sources listed on each bank item). Name meanings are checked, because folk etymologies are common. A fact check in v1.49.0 reviewed every place's fact, significance and notes plus base roles, ICAO codes and point positions; see the [changelog](../app/changelog.json). Report errors with the in-app "Report a problem" link (type "Wrong info").
