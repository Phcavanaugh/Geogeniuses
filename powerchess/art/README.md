# Power Chess art

Every picture in the game is a file listed in `art/sets.js`. Swap a file, or add a whole new set, without touching game code.

| Slot | Files | Size | Notes |
|---|---|---|---|
| `pieces` | 12 (wP wN wB wR wQ wK, bP bN bB bR bQ bK) | 512x512, transparent | Standing on the bottom edge, about 5% margin. White and Black must differ in brightness, not only color. Must read at 44 px. |
| `mineW`, `mineB` | 2 | 256x256, transparent | Whose mine it is has to be obvious |
| `ice` | 1 | 512x512, see-through | Drawn on top of a frozen piece |
| `board` | 1, optional | 2048x2048 | Whole board, a1 (dark) at bottom left, no letters. Otherwise set `light` and `dark` colors |
| `effects.<power>.projectile` | rock, fire, spit, shatter, freeze | 256x256, transparent | Flies from the attacker to the target. A spit uses the swallowed piece if none is given |
| `effects.<power>.impact` | rock, fire, spit, shatter, freeze, detonate, disarm, capture | One row of square frames, each 256x256 | `{ sheet, frames, ms, size }`; `size` is in squares |

`heading` turns a projectile to face its target (degrees clockwise from right). `particles: true` keeps the built-in sparks on top of an impact picture.

The title picture is `art/battle/cover.webp`, set in `css/style.css`. The Battle set was made in ChatGPT, then repaired and shrunk with `tools/prepare_battle_art.py`.

Missing slots fall back to the classic set and the built-in particle effects. After changing art, raise the `?v=` numbers in `index.html`.

## Interface

Stone panels, board frame and backdrop are in `art/ui/`, drawn by `tools/make_ui_art.py`. Fonts (Grenze Gotisch and Alegreya Sans, both under the free SIL Open Font License) are in `fonts/`.
