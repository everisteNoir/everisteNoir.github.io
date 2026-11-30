# Regression fixtures — v5.8.1

- `viewport-first-regression.html?start=top`: initial top viewport.
- `viewport-first-regression.html?start=bottom`: initial bottom viewport and scroll restoration.
- `typing-regression.html`: inline DOM character reveal, insertion-boundary caret, varied pace, correction, white-first styling, delayed formatting and staged hyperlink action.
- `font-wrap-regression.html`: width adjustment after font swap.
- `semantic-color-regression.html`: phrase-scoped accents and white-first defaults.
- `run-playwright-regressions.py`: Chromium runner. Each named scenario is designed to run in its own fresh browser process.
- `engine-invariants.test.cjs`: static source and fixture assertions.

The PNG files are captured regression evidence, not animation recordings. Historical v5.8.0 docs and runtime data are retained under their original filenames for comparison.

## Run individual scenarios

```bash
node --check js/swarm-rebuild.js
node tests/engine-invariants.test.cjs
python tests/run-playwright-regressions.py --only desktop-top
python tests/run-playwright-regressions.py --only desktop-bottom
python tests/run-playwright-regressions.py --only mobile-top
python tests/run-playwright-regressions.py --only mobile-bottom
python tests/run-playwright-regressions.py --only typing
```

The runner uses an installed system Chromium when found (`chromium`, `chromium-browser` or `google-chrome`); otherwise it uses Playwright's managed Chromium installation.
