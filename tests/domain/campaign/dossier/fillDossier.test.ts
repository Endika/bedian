import { describe, expect, test } from 'vitest';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { fillDossier } from '../../../../src/domain/campaign/dossier/fillDossier';
import { id, makeDossier, makeLinkedDossier } from './dossierFixtures';

/** The dossier with every text of its own changed, as a model that rewrites everything would send it. */
const rewritten = (dossier: Dossier): Dossier =>
  JSON.parse(JSON.stringify(dossier), (key, value) =>
    typeof value === 'string' && !/id/i.test(key) && !/^d0551e00/.test(value)
      ? `Otro ${value}`
      : value,
  );

const blanked = (dossier: Dossier): Dossier =>
  JSON.parse(JSON.stringify(dossier), (key, value) =>
    typeof value === 'string' && !/id/i.test(key) && !/^d0551e00/.test(value) ? ' \n' : value,
  );

describe('fillDossier', () => {
  test('never changes what is written or linked, whatever is proposed', () => {
    const mine = makeLinkedDossier();
    const proposal = rewritten({
      ...mine,
      scenes: [{ ...mine.scenes[0]!, placeIds: [id(80)], npcIds: [id(81)], treasureIds: [id(82)] }],
      encounters: [{ ...mine.encounters[0]!, placeId: id(80), foeList: [] }],
      places: [{ ...mine.places[0]!, mapId: id(83) }],
    });
    expect(fillDossier(mine, proposal)).toEqual({ dossier: mine, added: 0, left: 0 });
  });

  test('takes every blank text, also of spaces and new lines', () => {
    const whole = makeDossier();
    expect(fillDossier(blanked(whole), whole)).toEqual({ dossier: whole, added: 0, left: 0 });
  });

  test('takes each blank text from the item with the same id, whatever the order', () => {
    const [npc] = makeDossier().npcs;
    const named = (number: number, name: string) => ({ ...npc!, id: id(number), name });
    const mine = makeDossier({ npcs: [named(51, ''), named(52, '')] });
    const proposal = makeDossier({ npcs: [named(52, 'Bren'), named(51, 'Ane')] });
    expect(fillDossier(mine, proposal).dossier.npcs.map(({ name }) => name)).toEqual([
      'Ane',
      'Bren',
    ]);
  });

  test('takes the links that are missing, but never a map or creatures next to written ones', () => {
    const linked = makeLinkedDossier();
    const { dossier } = fillDossier(makeDossier(), linked);
    expect(dossier.scenes).toEqual(linked.scenes);
    expect(dossier.encounters[0]).toEqual({
      ...makeDossier().encounters[0],
      placeId: linked.encounters[0]!.placeId,
    });
    expect(dossier.places[0]!.mapId).toBeNull();
  });

  test('takes the creatures, as a text and as a list, for an encounter with neither', () => {
    const linked = makeLinkedDossier();
    const mine = { ...linked, encounters: [{ ...linked.encounters[0]!, foes: ' ', foeList: [] }] };
    expect(fillDossier(mine, linked).dossier).toEqual(linked);
  });

  test('proposes no creatures for an encounter that has some in its list', () => {
    const linked = makeLinkedDossier();
    const mine = { ...linked, encounters: [{ ...linked.encounters[0]!, foes: '' }] };
    expect(fillDossier(mine, linked).dossier.encounters[0]!.foes).toBe('');
  });

  test('puts what is new after what there was, in every section', () => {
    const mine = makeDossier();
    const [scene, place, npc, encounter, treasure, secret] = [
      { ...mine.scenes[0]!, id: id(41) },
      { ...mine.places[0]!, id: id(42) },
      { ...mine.npcs[0]!, id: id(43) },
      { ...mine.encounters[0]!, id: id(44) },
      { ...mine.treasures[0]!, id: id(45) },
      { ...mine.secrets[0]!, id: id(46) },
    ];
    const proposal = makeDossier({
      scenes: [scene],
      places: [place],
      npcs: [npc],
      encounters: [encounter],
      treasures: [treasure],
      secrets: [secret],
    });
    expect(fillDossier(mine, proposal)).toEqual({
      dossier: {
        ...mine,
        scenes: [mine.scenes[0], scene],
        places: [mine.places[0], place],
        npcs: [mine.npcs[0], npc],
        encounters: [mine.encounters[0], encounter],
        treasures: [mine.treasures[0], treasure],
        secrets: [mine.secrets[0], secret],
      },
      added: 6,
      left: 0,
    });
  });

  test('stops at the most a section holds, and says how many were left out', () => {
    const scenes = (from: number, count: number) =>
      Array.from({ length: count }, (_, n) => ({ ...makeDossier().scenes[0]!, id: id(from + n) }));
    const result = fillDossier(
      makeDossier({ scenes: scenes(100, 28) }),
      makeDossier({ scenes: scenes(200, 5) }),
    );
    expect(result.dossier.scenes.map((scene) => scene.id).slice(27)).toEqual([
      id(127),
      id(200),
      id(201),
    ]);
    expect([result.added, result.left]).toEqual([2, 3]);
  });
});
