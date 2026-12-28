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
    concentrations: {
      of: async ([characterId = '']) =>
        characterId === 'keeper' ? [{ characterId, spellId: 'moonbeam', level: 3 }] : [],
    },
    readSpell: (character, rules, { spellId, level, keptAt }) =>
      character === ilan && rules === profile && spellId !== 'wish' && level === 2
        ? { ok: true, spell: { ...bolt, id: `${spellId} ${keptAt}` } }
        : { ok: false, code: 'spell_not_ready' },
  });

test('reads the spell on the sheet of its caster, with the rules of that sheet', async () => {
  const casters = known();
  const ready = (characterId: string, spellId = 'fire-bolt') =>
    casters.ready('c1', characterId, { spellId, level: 2 });
  expect(await ready('ilan')).toStrictEqual({ ok: true, spell: { id: 'fire-bolt undefined' } });
  expect(await ready('ilan', 'wish')).toStrictEqual({ ok: false, error: 'spell_not_ready' });
  expect(await ready('nobody')).toStrictEqual({ ok: false, error: 'unavailable' });
  expect(await ready('odd')).toStrictEqual({ ok: false, error: 'unavailable' });
});

test('says at what level its caster keeps up that same spell', async () => {
  const kept = (spellId: string) => known().ready('c1', 'keeper', { spellId, level: 2 });
  expect(await kept('moonbeam')).toStrictEqual({ ok: true, spell: { id: 'moonbeam 3' } });
  expect(await kept('fire-bolt')).toStrictEqual({ ok: true, spell: { id: 'fire-bolt undefined' } });
});
