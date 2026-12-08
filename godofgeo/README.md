# God of Geo

A short-run evolution game at geogeniuses.win/godofgeo. Guide a people through 8 generations against a coming catastrophe.

- **Run:** pick a catastrophe (Ice Age, Rising Seas; Drought and Age of Beasts unlock with wins). It ramps up over 8 generations.
- **Each generation:** pick 1 of 3 cards (every card has an upside and a cost), watch the generation play out on the map, then choose the heir.
- **Evolution:** six genes (size, fur, legs, horns, brains, fins), all visible on the creatures. Children inherit from both parents, are pushed toward whatever killed the last generation, and the ruling family has the most children.
- **Neighbours:** 3 rival peoples, each with its own leanings. The biggest may raid you; cards let you raid the weakest or marry into the strongest. Peoples can die out.
- **Trait guide:** 📖 in the top bar (and on the card and heir screens) explains what each trait helps and hurts.
- **Species:** each time your people drift far enough from the founders, they become a new named species.
- **Win:** survive generation 8. ★ survive, ★★ 20+ people, ★★★ two new species. Wins unlock catastrophes and 6 bonus cards.

Code: `js/sim.js` (engine, no drawing), `js/draw.js` (creatures and map), `js/app.js` (screens). Static site, no build step.
`npm test` runs engine tests; `npm run balance` autoplays runs per catastrophe (random vs lookahead player).
