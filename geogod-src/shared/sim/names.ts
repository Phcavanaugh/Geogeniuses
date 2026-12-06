import { Rng } from '../rng';

// Original syllable-based names (no real-world cultural association).
const START = ['Ba', 'Bo', 'Ca', 'Da', 'Do', 'El', 'Fa', 'Fi', 'Ga', 'Ha', 'Il', 'Ja', 'Ka', 'Ki', 'La', 'Lo', 'Ma', 'Mi', 'Na', 'No',
  'Ol', 'Pa', 'Pi', 'Ra', 'Ro', 'Sa', 'Si', 'Ta', 'To', 'Ul', 'Va', 'Wi', 'Ya', 'Za', 'Zo', 'Ar', 'Bel', 'Cor', 'Dun', 'Em', 'Fen'];
const MID = ['', '', 'ri', 'la', 'no', 'ma', 'ti', 've', 'lo', 'ra', 'shi', 'du', 'mi', 'ka', 'be'];
const END = ['n', 'r', 'l', 'a', 'o', 'e', 'is', 'en', 'ar', 'ul', 'ia', 'on', 'ek', 'um', 'y', 'ith', 'os', 'ani', 'ett'];

export function makeName(rng: Rng): string {
  return rng.pick(START) + rng.pick(MID) + rng.pick(END);
}
const SET = ['Ember', 'Stone', 'Willow', 'Bright', 'River', 'Oak', 'Hollow', 'Moss', 'Sun', 'Cedar', 'Fern', 'Ash'];
const SET2 = ['ford', 'hold', 'stead', 'vale', 'haven', 'reach', 'field', 'rest', 'glen', 'cross'];
export function makePlaceName(rng: Rng): string { return rng.pick(SET) + rng.pick(SET2); }
