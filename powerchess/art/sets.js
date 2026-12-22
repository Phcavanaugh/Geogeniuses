/*
 * ART SETS. This is the only file to edit when new graphics arrive.
 *
 * To add a set: put its images in art/<name>/, copy the "classic" block below,
 * change the names, and it appears in the in-game menu. Leave out anything you
 * don't have yet and the classic version is used. PNG, WebP and SVG all work.
 * Sizes and every supported slot are listed in art/README.md.
 */
window.POWER_CHESS_ART = {
  classic: {
    label: 'Classic',
    folder: 'art/classic/',
    pieces: { wP: 'wP.svg', wN: 'wN.svg', wB: 'wB.svg', wR: 'wR.svg', wQ: 'wQ.svg', wK: 'wK.svg',
              bP: 'bP.svg', bN: 'bN.svg', bB: 'bB.svg', bR: 'bR.svg', bQ: 'bQ.svg', bK: 'bK.svg' },
    mineW: 'mine-w.svg', mineB: 'mine-b.svg', ice: 'ice.svg',
    light: '#ece4d2', dark: '#aaa88f',   // square colors
    board: null,                         // or one image for the whole board, a1 at bottom left
    effects: {
      rock: { projectile: 'rock.svg' },  // image that flies
      // Any power can also have an impact animation: one image with the frames side by side, for example
      // fire: { impact: { sheet: 'fire-hit.png', frames: 8, ms: 500, size: 1.6 } },
      // Slots: rock, fire, spit, shatter, freeze, detonate, disarm, capture
    },
  },
};
