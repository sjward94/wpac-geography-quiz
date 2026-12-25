# Deployment

The `app/` folder is the whole site. Any static host works.

## GitHub Pages
1. Public repository (free Pages requires a public repo on a free plan).
2. The workflow `.github/workflows/pages.yml` runs the tests, then publishes `app/` to Pages on each push to `main`. Pull requests run the tests only.
3. Share the Pages URL with the unit. Users can "Add to Home Screen" for an app-like icon and offline use.

### Workflow jobs
```
test ──▶ build ──▶ deploy
         (stamp,     (deploy-pages,
          upload)     one retry)
```
- **test**: `npm ci`, data check, unit and integration tests.
- **build**: stamps the build id, then uploads `app/` as the `github-pages` artifact.
- **deploy**: publishes that artifact. It runs in its own job so the upload is finished first. If GitHub reports `No artifacts named "github-pages" were found`, it waits 30 seconds and tries once more. That error came from GitHub briefly not seeing a finished upload (Dec 2026), and a re-run always fixed it.

## Releases, versions and updates
1. Add an entry at the top of `app/changelog.json` (`version`, `date`, `notes`) and set the same `version` in `package.json`. A test fails if they differ.
2. Push to `main`. The workflow stamps `app/build.json` with the commit id and deploy time, and renames the service worker cache to the commit id.
3. On each phone, the changed service worker installs in the background. The app shows **"A new version is available. Update"**. Tapping it reloads into the new version, then shows the new changelog entries once under "What's new".
4. The app checks for updates on launch and whenever it comes back to the foreground.

The menu shows `v<version> · Updated <deploy date>` with a link to all release notes.

## Sharing
The **Share & install** screen (⚙️ Settings & help) shows a QR code (`app/icons/qr.svg`), a Share/Copy link button, and Add to Home Screen steps for iPhone and Android. Regenerate the QR with `npm run qr -- <url> qr.png` if the address changes.

### Link previews

`app/index.html` has Open Graph and Twitter card tags, so a link sent by text, email or chat shows a card with the app's name, a one-line description and `app/icons/share-card.jpg` (1200 x 630). These tags need absolute URLs: if the site moves, update `og:url` and `og:image`. Chat apps cache previews, so a change can take a while to show on links already shared.

## Before publishing
- Confirm every item is from a public source.
- Run `npm run check:data` and `npm test`.

## Feedback form
Feedback goes to a Google Form owned by the maintainer, so reporters need no account and the site needs no backend.

1. The form has four questions in this order: Type (multiple choice: Bug / Wrong info / Feature request / Other), Question or item (short answer), Details (paragraph), Device (short answer).
2. From the form's "Get pre-filled link", copy the `.../viewform` address and each `entry.NNN` id into `FEEDBACK_CONFIG` in `app/js/feedback.js`.
3. The type labels in `FEEDBACK_CONFIG.types` must match the form's options exactly, or the choice won't pre-select.

Links appear on the menu ("Send feedback"), after each answer ("Report this question", pre-filled with the item name and id), and in Study mode. While `formUrl` is empty they are hidden.
