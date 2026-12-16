# Bank or Bust

A push-your-luck card game that teaches the odds. Plain HTML, CSS and JavaScript, installable, works offline.

- `app/` is the source. `scripts/deploy.sh dev|prod` copies it to `dev/` or the root.
- `tests/` has the rule, odds and browser tests (`npm test`).
- Pass and play: 1 to 4 humans (names saved) and 0 to 5 computers share one phone, 2 to 6 seats. Seats are shuffled with the game's seed at the start of every game. Odds panel, call review and stats are kept per name.
- Each copy keeps its own offline cache (`bob-root-v2`, `bob-dev-v2`). The old shared `bob-v1` is never deleted by an update.
