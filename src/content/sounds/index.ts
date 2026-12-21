export const SOUND_LICENSE = {
  name: 'CC0 1.0',
  url: 'https://creativecommons.org/publicdomain/zero/1.0/',
};

export type SoundPack = {
  title: string;
  author: { name: string; url: string };
  page: string;
  /** What it is used for in Bedian, in Spanish. */
  usedFor: string;
};

const OGA = 'https://opengameart.org';

export const SOUND_PACKS: readonly SoundPack[] = [
  {
    title: '80 CC0 RPG SFX',
    author: { name: 'rubberduck', url: `${OGA}/users/rubberduck` },
    page: `${OGA}/content/80-cc0-rpg-sfx`,
    usedFor: 'Espada, escudo, magia y fuego',
  },
  {
    title: 'RPG Sound Pack',
    author: { name: 'artisticdude', url: `${OGA}/users/artisticdude` },
    page: `${OGA}/content/rpg-sound-pack`,
    usedFor: 'Fallo, crítico, pifia y caída',
  },
  {
    title: 'Fantasy Sound Effects (Tinysized SFX)',
    author: { name: 'Vehicle', url: `${OGA}/users/vehicle` },
    page: `${OGA}/content/fantasy-sound-effects-tinysized-sfx`,
    usedFor: 'Espada, crítico, escudo y flecha en el aire',
  },
  {
    title: 'Punch',
    author: { name: 'qubodup', url: `${OGA}/users/qubodup` },
    page: `${OGA}/content/punch`,
    usedFor: 'Golpe',
  },
  {
    title: 'Cure Magic',
    author: { name: 'Someoneman', url: `${OGA}/users/someoneman` },
    page: `${OGA}/content/cure-magic`,
    usedFor: 'Curación',
  },
  {
    title: 'Medieval sound effects - Weapon Textures',
    author: { name: 'MedicineStorm', url: `${OGA}/users/medicinestorm` },
    page: `${OGA}/content/medieval-sound-effects-weapon-textures`,
    usedFor: 'Disparo de arco',
  },
];
