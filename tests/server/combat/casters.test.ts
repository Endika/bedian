import { expect, test } from 'vitest';
import type { Character } from '../../../src/domain/character/Character';
import type { DirectSpell } from '../../../src/domain/character/DirectSpell';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { createCasters } from '../../../src/server/combat/casters';

const ilan = { id: 'ilan' } as Character;
const profile = { id: 'srd-5.2' } as RuleProfile;
const bolt = { id: 'fire-bolt' } as DirectSpell;

const known = () =>
  createCasters({
    sheets: {
      sheet: async (campaignId, characterId) =>
        campaignId !== 'c1' || characterId === 'nobody'
          ? null
          : { character: ilan, profileId: characterId === 'odd' ? 'house' : 'srd-5.2' },
    },
    profiles: { load: async (id) => (id === 'srd-5.2' ? profile : null) },
    readSpell: (character, rules, { spellId, level }) =>
      character === ilan && rules === profile && spellId === 'fire-bolt' && level === 2
        ? { ok: true, spell: bolt }
        : { ok: false, code: 'spell_not_ready' },
  });

test('reads the spell on the sheet of its caster, with the rules of that sheet', async () => {
  const casters = known();
  const ready = (characterId: string, spellId = 'fire-bolt') =>
    casters.ready('c1', characterId, { spellId, level: 2 });
  expect(await ready('ilan')).toStrictEqual({ ok: true, spell: bolt });
  expect(await ready('ilan', 'wish')).toStrictEqual({ ok: false, error: 'spell_not_ready' });
  expect(await ready('nobody')).toStrictEqual({ ok: false, error: 'unavailable' });
  expect(await ready('odd')).toStrictEqual({ ok: false, error: 'unavailable' });
});
