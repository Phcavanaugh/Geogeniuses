# God of Geo art

Painted by ChatGPT from the art brief (batch 1 + batch 2), resized to WebP here.

- Creature parts (grey, tinted in code): `body`, `fur_light`, `fur_heavy`, `horns_small`, `horns_large`, `fins_small`, `fins_large`, `head_big_brain`, `leg_long`. `js/art.js` assembles them per creature; the `RIG` table there says where each part sits on the body (512×512 space, feet at y = 420).
- Map: `tile_grass`, `tile_sand`, `tile_snow`, `tile_dry_earth` (repeating textures), `pine_tree`, `snowy_pine`, `dead_tree` (drought), `boulder`, `reeds` (shorelines), `camp`, `wolf`, `mammoth`. `FOOT` in `js/art.js` gives each sprite's ground line.
- Catastrophe paintings: `cata_ice`, `cata_seas`, `cata_drought`, `cata_beasts` (title cards, intro, end screen).

Not used yet: the humanoid alternate set (several had a fake checkerboard instead of real transparency), `head_normal`, `leg_short`.
- Card paintings (10 of 22): `card_breed`, `card_hand`, `card_exodus`, `card_fire`, `card_hunt`, `card_winter`, `card_manna`, `card_storm`, `card_plague`, `card_prophet`. Add a key to `CARD_ART` in `js/app.js` when a new one arrives.

Still wanted from the brief: the other 12 card paintings, trait/danger icons, title background.
