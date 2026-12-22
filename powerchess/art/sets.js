/*
 * ART SETS. This is the only file to edit when new graphics arrive.
 *
 * To add a set: put its images in art/<name>/, copy the "classic" block below,
 * change the names, and it appears in the in-game menu. Leave out anything you
 * don't have yet and the classic version is used. PNG, WebP and SVG all work.
 * Sizes and every supported slot are listed in art/README.md.
 */
window.POWER_CHESS_ART = {
  // The first set is the one new players see.
  battle: {
    label: 'Battle',
    folder: 'art/battle/',
    pieces: { wP: 'wP.webp', wN: 'wN.webp', wB: 'wB.webp', wR: 'wR.webp', wQ: 'wQ.webp', wK: 'wK.webp',
              bP: 'bP.webp', bN: 'bN.webp', bB: 'bB.webp', bR: 'bR.webp', bQ: 'bQ.webp', bK: 'bK.webp' },
    mineW: 'mine-w.webp', mineB: 'mine-b.webp', ice: 'ice.webp',
    light: '#d8ccb0', dark: '#7e8168', board: 'board.webp',
    // heading: the way the picture points, in degrees clockwise from right, so it can be turned to face its target
    // particles: true keeps the built-in sparks and debris as well
    effects: {
      rock: { projectile: 'rock.webp', impact: { sheet: 'rock-hit.webp', frames: 8, ms: 600, size: 1.9, particles: true } },
      fire: { projectile: 'fire.webp', heading: 135, impact: { sheet: 'fire-hit.webp', frames: 8, ms: 650, size: 1.9, particles: true } },
      spit: { impact: { sheet: 'spit-hit.webp', frames: 8, ms: 550, size: 1.8, particles: true } },
      freeze: { projectile: 'freeze.webp', heading: 115, impact: { sheet: 'freeze-hit.webp', frames: 8, ms: 650, size: 1.9, particles: true } },
      shatter: { projectile: 'shatter.webp', heading: 125, impact: { sheet: 'shatter-hit.webp', frames: 8, ms: 650, size: 2.1, particles: true } },
      detonate: { impact: { sheet: 'detonate-hit.webp', frames: 8, ms: 850, size: 2.7, particles: true } },
      disarm: { impact: { sheet: 'disarm-hit.webp', frames: 8, ms: 600, size: 1.6, particles: true } },
      capture: { impact: { sheet: 'capture-hit.webp', frames: 8, ms: 380, size: 1.5, particles: true } },
    },
  },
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
