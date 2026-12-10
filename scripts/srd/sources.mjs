export const SRD_COMMIT = '329763f57a6991391fd063aec7a42737b9042878';

const BASE_URL = `https://raw.githubusercontent.com/5e-bits/5e-srd-api/${SRD_COMMIT}/packages/5e-database/src/2024/en`;

/** The 5e-bits files the importer reads, by the key it gives them. */
export const SRD_FILES = {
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
};

export function sourceUrl(fileName) {
  return `${BASE_URL}/${fileName}`;
}

export function readSource(readJson) {
  return Object.fromEntries(
    Object.entries(SRD_FILES).map(([key, fileName]) => [key, readJson(fileName)]),
  );
}
