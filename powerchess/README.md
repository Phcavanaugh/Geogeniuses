# Power Chess

A game by **William Cavanaugh**. Live at geogeniuses.win/powerchess. Keep his credit on the title screen, game header, rules and share image.

| File | What it is |
|---|---|
| `js/engine.js` | The rules, from William's rulebook, with one change: a rock needs a clear line (the rulebook let it fly over friends). No graphics in here |
| `js/ai.js`, `js/worker.js` | The computer player (easy, medium, hard) |
| `art/sets.js` | **Where new graphics plug in.** Slots and sizes are in `art/README.md` |
| `js/effects.js` | One animation function per power, plus sounds |
| `js/board.js` | Draws a position and plays back what happened |
| `js/app.js` | Screens, turns, saved games, links between friends |
| `tests/rules.test.js` | Rulebook checks: `node powerchess/tests/rules.test.js` |

No server: a game against a friend travels inside the link itself. After changing any file, raise the `?v=` numbers in `index.html` and the two in `js/app.js`.
Moves in links and saved games are stored in a fixed format (`pack` in `engine.js`), so a rule change can break games in progress.
