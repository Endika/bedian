import { describe, expect, test } from 'vitest';
import { renderRules } from '../../../src/application/ai/renderRules';
import { smallProfile } from './contextFixtures';

describe('the rules', () => {
  test('summarises the rules of the profile', () => {
    expect(renderRules(smallProfile)).toBe(
      [
        '# Rules in play: D&D · SRD 5.2',
        'Mechanics: srd-5.2. Base currency: cp. Maximum level: 20.',
        'Abilities: str Fuerza, dex Destreza',
        'Skills: acrobatics Acrobacias (dex), animal-handling Trato con animales (wis)',
        'Classes: fighter Guerrero',
        'Species: human Humano',
        'Conditions: grappled Agarrado, restrained Apresado',
        'Damage types: acid Ácido, bludgeoning Contundente',
      ].join('\n'),
    );
  });
});
