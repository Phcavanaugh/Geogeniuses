import worldCfg from '../config/world.json';

export const enum T {
  Ocean = 0, Lake = 1, River = 2, Beach = 3, Grassland = 4, TemperateForest = 5,
  TropicalForest = 6, Desert = 7, Savanna = 8, Tundra = 9, Mountain = 10, Swamp = 11, Volcanic = 12,
}

export interface TerrainDef {
  id: number; key: string; name: string;
  water: boolean; drinkable: boolean; passable: boolean;
  moveCost: number;          // multiplier on walking time
  forageMax: number;         // max edible plant/fish biomass on the tile (food units)
  forageRegrow: number;      // fraction of the gap to max regrown per day in growing season
  woodMax: number;           // trees
  fertility: number;         // base soil fertility 0-100
  poison: number;            // chance a forage trip here is poisonous
}

export const TERRAIN: TerrainDef[] = (worldCfg as any).terrains;
export const TERRAIN_BY_KEY: Record<string, TerrainDef> = Object.fromEntries(TERRAIN.map(t => [t.key, t]));
