import { describe, expect, test } from 'vitest';
import { SOUND_LICENSE, SOUND_PACKS } from '../../src/content/sounds';

describe('the credits of the recorded sounds', () => {
  test('are all under CC0 1.0', () => {
    expect(SOUND_LICENSE).toStrictEqual({
      name: 'CC0 1.0',
      url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    });
  });

  test('name each pack, its author and what it is used for', () => {
    expect(SOUND_PACKS).toStrictEqual([
      {
        title: '80 CC0 RPG SFX',
        author: { name: 'rubberduck', url: 'https://opengameart.org/users/rubberduck' },
        page: 'https://opengameart.org/content/80-cc0-rpg-sfx',
        usedFor: 'Espada, escudo, magia y fuego',
      },
      {
        title: 'RPG Sound Pack',
        author: { name: 'artisticdude', url: 'https://opengameart.org/users/artisticdude' },
        page: 'https://opengameart.org/content/rpg-sound-pack',
        usedFor: 'Fallo, crítico, pifia y caída',
      },
      {
        title: 'Fantasy Sound Effects (Tinysized SFX)',
        author: { name: 'Vehicle', url: 'https://opengameart.org/users/vehicle' },
        page: 'https://opengameart.org/content/fantasy-sound-effects-tinysized-sfx',
        usedFor: 'Espada, crítico, escudo y flecha en el aire',
      },
      {
        title: 'Punch',
        author: { name: 'qubodup', url: 'https://opengameart.org/users/qubodup' },
        page: 'https://opengameart.org/content/punch',
        usedFor: 'Golpe',
      },
      {
        title: 'Cure Magic',
        author: { name: 'Someoneman', url: 'https://opengameart.org/users/someoneman' },
        page: 'https://opengameart.org/content/cure-magic',
        usedFor: 'Curación',
      },
      {
        title: 'Medieval sound effects - Weapon Textures',
        author: { name: 'MedicineStorm', url: 'https://opengameart.org/users/medicinestorm' },
        page: 'https://opengameart.org/content/medieval-sound-effects-weapon-textures',
        usedFor: 'Disparo de arco',
      },
    ]);
  });
});
