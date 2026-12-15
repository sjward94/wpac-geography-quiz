# Data format

Quiz items live in `app/data/locations.geojson`, a GeoJSON `FeatureCollection` in WGS84.

## Feature properties
| Property | Required | Notes |
|---|---|---|
| `id` | yes | Unique, kebab-case. |
| `name` | yes | Shown to users. |
| `category` | yes | `strait`, `sea`, `island`, `island_chain`, `country`, `base`, `port`, `seabed`, `other` |
| `region` | yes | `nwpac` or `wpac` |
| `aliases` | no | Array of other names, shown in Study mode. |
| `fact` | no | One short public fact. |
| `sources` | no | Array of URLs. |
| `operator` | no | Bases only: `us`, `cn`, `ru`, `kp` (North Korea) or `other`. If missing, derived from `subcategory` (`us_*` US, `plan_base` China, `rfn_base` Russia, `dprk_base` North Korea, else other). The app splits bases into these five menu categories. |
| `icao` | no | 4-letter airfield code. Shown in Study mode and in answer feedback. |
| `subcategory`, `iso_a3`, `difficulty`, `needs_review`, ... | no | Extra properties are kept or ignored. `iso_a3` is used to find country shapes. |

## Geometry
- `Polygon` / `MultiPolygon` for seas, straits, islands, island chains.
- `Point` for bases and ports.
- `seabed` (trenches, basins, rises, banks, seamounts) may be any type: polygons traced from Natural Earth 1:10m depth contours by the question bank (`src/seabed.py`), lines for ridges and seamount chains, and points only for single spots (Challenger Deep, the Hawaiian-Emperor Bend).
- `LineString` / `MultiLineString` for line concepts (e.g. First Island Chain).
- `null` is allowed only for `country`; the shape is taken from `basemap.geojson`.

Keep coordinates to 3 decimals and the file under about 2 MB so it loads quickly on phones.

## Updating the questions
1. Replace `app/data/locations.geojson`.
2. Run `npm run check:data` and fix anything it reports.
3. Run `npm test`.
4. Bump `CACHE` in `app/sw.js` (e.g. `wpac-quiz-v2`) so phones pick up the new data.

## Where the data comes from
The question bank is compiled separately (public sources only) and delivered as `locations.geojson`. Items flagged `needs_review: true` have hand-drawn outlines or approximate points that may still change; ids stay stable so saved scores are unaffected.

Integration tests use `tests/fixtures/locations.sample.geojson`, not the live data, so updating the question bank never breaks UI tests. A separate test checks that the bundled data loads without warnings.

## Rebuilding the depth shading
Download `ne_10m_bathymetry_all.zip` from `https://naturalearth.s3.amazonaws.com/10m_physical/`, unzip it, and run `node scripts/build-bathymetry.mjs <folder>`.

## Rebuilding the basemap
Download `ne_50m_admin_0_countries.geojson` from the Natural Earth repository and run `npm run build:basemap -- <path>`. The clip box is `REGION_BBOX` in `scripts/build-basemap.mjs`.

## Optional: `significance`
One line (25 words or fewer, public sources) on why a strait or chokepoint matters: shipping, submarine transit or ASW. Shown after the answer and in Study as "Why it matters". Supplied by the question bank on all straits.

## Optional: `mnemonic`
A short memory tip (15 words or fewer) for places that are easy to mix up. Shown after the answer and in Study as "Memory tip". Edited in the question-bank spreadsheet's mnemonic column.

## Memory aids: `app/data/place-notes.json`
Pronunciation, name meaning, a "did you know" fact, why it matters and memory tips, kept outside the bank so rebuilds don't wipe them. Notes can also fill `significance` and `mnemonic` where the bank has none. See [place-notes.md](place-notes.md).

## Transit routes: `app/data/routes.json`
`{ "routes": [{ "id", "name", "from": "<place id or null>", "to": "<text>", "steps": [{ "id": "<place id>", "accept": ["<other ids that count>"] }] }] }`. Steps are in the order a ship passes them. A test checks every id exists in the question bank; a route with an unknown id is skipped with a console warning.
