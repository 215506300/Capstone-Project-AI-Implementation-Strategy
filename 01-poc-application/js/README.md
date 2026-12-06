# js

The JavaScript for the proof-of-concept, loaded by `../index.html` in this order:

- **data.js** - case facts, declared thresholds, the weekly metro signals, and the
  four-tier delegation scores. The single source of truth for numbers.
- **brake.js** - the brake engine: `evaluateMetro`, `routeOffer`, `decideException`,
  `generateLetter`, `tabletopChecks`. Pure functions, no DOM, so they are unit-tested
  in `../tests/`.
- **app.js** - UI state and rendering; forwards user actions to the engine.
