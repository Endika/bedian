import { expect, it } from 'vitest';
import { readSource, SRD_COMMIT, SRD_FILES, sourceUrl } from '../../../scripts/srd/sources.mjs';

it('pins the 5e-bits commit', () => {
  expect(SRD_COMMIT).toBe('329763f57a6991391fd063aec7a42737b9042878');
});

it('builds raw urls at the pinned commit', () => {
  expect(sourceUrl('5e-SRD-Skills.json')).toBe(
    'https://raw.githubusercontent.com/5e-bits/5e-srd-api/329763f57a6991391fd063aec7a42737b9042878/packages/5e-database/src/2024/en/5e-SRD-Skills.json',
  );
});

it('lists the files the importer reads', () => {
  expect(SRD_FILES).toEqual({
    abilities: '5e-SRD-Ability-Scores.json',
    skills: '5e-SRD-Skills.json',
    languages: '5e-SRD-Languages.json',
    classes: '5e-SRD-Classes.json',
    levels: '5e-SRD-Levels.json',
    features: '5e-SRD-Features.json',
    traits: '5e-SRD-Traits.json',
    species: '5e-SRD-Species.json',
    backgrounds: '5e-SRD-Backgrounds.json',
    feats: '5e-SRD-Feats.json',
    equipment: '5e-SRD-Equipment.json',
    weaponProperties: '5e-SRD-Weapon-Properties.json',
    weaponMasteries: '5e-SRD-Weapon-Mastery-Properties.json',
    spells: '5e-SRD-Spells.json',
    magicSchools: '5e-SRD-Magic-Schools.json',
    magicItems: '5e-SRD-Magic-Items.json',
    poisons: '5e-SRD-Poisons.json',
    monsters: '5e-SRD-Monsters.json',
  });
});

it('reads every file through the given reader', () => {
  const read: string[] = [];
  const source = readSource((fileName) => {
    read.push(fileName);
    return { from: fileName };
  });
  expect(read).toEqual(Object.values(SRD_FILES));
  expect(source).toEqual(
    Object.fromEntries(Object.entries(SRD_FILES).map(([key, name]) => [key, { from: name }])),
  );
});
