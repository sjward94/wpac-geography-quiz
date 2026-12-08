# Deployment

The `app/` folder is the whole site. Any static host works.

## GitHub Pages (planned)
1. Public repository (free Pages requires a public repo on a free plan).
2. A GitHub Actions workflow runs the tests, then publishes `app/` to Pages on each push to `main`.
3. Share the Pages URL with the unit. Users can "Add to Home Screen" for an app-like icon and offline use.

## Before publishing
- Confirm every item is from a public source.
- Run `npm run check:data` and `npm test`.
