import type { CreatureIconId } from '../../application/assets/creatureIcon';
import angelWings from './angel-wings.svg?url';
import brainTentacle from './brain-tentacle.svg?url';
import carnivorousPlant from './carnivorous-plant.svg?url';
import dragonHead from './dragon-head.svg?url';
import dreadSkull from './dread-skull.svg?url';
import fairy from './fairy.svg?url';
import fireRing from './fire-ring.svg?url';
import giant from './giant.svg?url';
import golemHead from './golem-head.svg?url';
import help from './help.svg?url';
import hydra from './hydra.svg?url';
import imp from './imp.svg?url';
import pawPrint from './paw-print.svg?url';
import person from './person.svg?url';
import slime from './slime.svg?url';

/** An icon from game-icons.net, licensed CC BY 3.0: the author has to be named wherever it is used. */
export type IconEntry = {
  /** What the icon stands for, in Spanish. */
  label: string;
  /** The icon's name on game-icons.net, which is also the name of its file here. */
  name: string;
  author: { name: string; url: string };
  src: string;
};

export const LORC = { name: 'Lorc', url: 'https://lorcblog.blogspot.com' };
export const DELAPOUITE = { name: 'Delapouite', url: 'https://delapouite.com' };
const SBED = { name: 'sbed', url: 'https://opengameart.org/content/95-game-icons' };

export const ICON_LICENSE = {
  name: 'CC BY 3.0',
  url: 'https://creativecommons.org/licenses/by/3.0/',
};

export function iconPageUrl(entry: IconEntry): string {
  const author = entry.author.name.toLowerCase();
  return `https://game-icons.net/1x1/${author}/${entry.name}.html`;
}

export const icons: Record<CreatureIconId, IconEntry> = {
  aberration: {
    label: 'Aberración',
    name: 'brain-tentacle',
    author: DELAPOUITE,
    src: brainTentacle,
  },
  beast: { label: 'Bestia', name: 'paw-print', author: LORC, src: pawPrint },
  celestial: { label: 'Celestial', name: 'angel-wings', author: LORC, src: angelWings },
  construct: { label: 'Constructo', name: 'golem-head', author: DELAPOUITE, src: golemHead },
  dragon: { label: 'Dragón', name: 'dragon-head', author: LORC, src: dragonHead },
  elemental: { label: 'Elemental', name: 'fire-ring', author: LORC, src: fireRing },
  fey: { label: 'Feérico', name: 'fairy', author: LORC, src: fairy },
  fiend: { label: 'Infernal', name: 'imp', author: LORC, src: imp },
  giant: { label: 'Gigante', name: 'giant', author: DELAPOUITE, src: giant },
  humanoid: { label: 'Humanoide', name: 'person', author: DELAPOUITE, src: person },
  monstrosity: { label: 'Monstruosidad', name: 'hydra', author: LORC, src: hydra },
  ooze: { label: 'Cieno', name: 'slime', author: DELAPOUITE, src: slime },
  plant: { label: 'Planta', name: 'carnivorous-plant', author: DELAPOUITE, src: carnivorousPlant },
  undead: { label: 'Muerto viviente', name: 'dread-skull', author: LORC, src: dreadSkull },
  generic: { label: 'Otras criaturas', name: 'help', author: SBED, src: help },
};
