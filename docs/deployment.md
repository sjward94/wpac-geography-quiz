# Deployment

The `app/` folder is the whole site. Any static host works.

## GitHub Pages (planned)
1. Public repository (free Pages requires a public repo on a free plan).
2. A GitHub Actions workflow runs the tests, then publishes `app/` to Pages on each push to `main`.
3. Share the Pages URL with the unit. Users can "Add to Home Screen" for an app-like icon and offline use.

## Before publishing
- Confirm every item is from a public source.
- Run `npm run check:data` and `npm test`.

## Feedback form
Feedback goes to a Google Form owned by the maintainer, so reporters need no account and the site needs no backend.

1. The form has four questions in this order: Type (multiple choice: Bug / Wrong answer or location / Feature request / Other), Question or item (short answer), Details (paragraph), Device (short answer).
2. From the form's "Get pre-filled link", copy the `.../viewform` address and each `entry.NNN` id into `FEEDBACK_CONFIG` in `app/js/feedback.js`.
3. The type labels in `FEEDBACK_CONFIG.types` must match the form's options exactly, or the choice won't pre-select.

Links appear on the menu ("Send feedback"), after each answer ("Report this question", pre-filled with the item name and id), and in Study mode. While `formUrl` is empty they are hidden.
