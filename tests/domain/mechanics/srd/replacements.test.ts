import { describe, expect, it } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { replacementIssues } from '../../../../src/domain/mechanics/srd/replacements';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { classLevels, feat, makeCharacter, srdProfile } from '../../character/characterFixtures';
import { only } from '../../character/issues';
import { spellsOf } from '../../character/spells';

const profile = await srdProfile();

const check = (before: Character, after: Partial<Character>, classId: string) =>
  replacementIssues(resolveCharacter(before, profile), { ...before, ...after }, classId);

const warlock = makeCharacter({
  classes: [classLevels('warlock', 3)],
  spells: spellsOf({
    warlock: {
      cantripIds: ['eldritch-blast', 'mage-hand'],
      preparedIds: ['hex', 'hellish-rebuke'],
    },
  }),
  classFeatureChoices: {
    'warlock-eldritch-invocations': { invocations: ['armor-of-shadows', 'agonizing-blast'] },
  },
});

describe('the cantrips and the prepared spells replaced', () => {
  it('are not counted for a feat that had nothing picked', () => {
    const skilled = makeCharacter({ feats: [feat('skilled')] });
    expect(
      check(
        skilled,
        {
          feats: [
            feat('skilled', {
              choices: {
                kind: 'proficiencies',
                skillIds: ['arcana', 'nature', 'religion'],
                toolIds: [],
              },
            }),
          ],
        },
        'fighter',
      ),
    ).toStrictEqual([]);
  });

  it('are none when nothing is dropped, however much is added', () => {
    expect(check(warlock, {}, 'warlock')).toStrictEqual([]);
    expect(
      check(
        warlock,
        {
          spells: spellsOf({
            warlock: {
              cantripIds: ['eldritch-blast', 'mage-hand', 'prestidigitation'],
              preparedIds: ['hex', 'hellish-rebuke', 'sleep'],
            },
          }),
        },
        'warlock',
      ),
    ).toStrictEqual([]);
  });

  it('are as many as the class lets it at a level, the first of those dropped being the ones that count', () => {
    const one = spellsOf({
      warlock: {
        cantripIds: ['eldritch-blast', 'prestidigitation'],
        preparedIds: ['hex', 'sleep'],
      },
    });
    expect(check(warlock, { spells: one }, 'warlock')).toStrictEqual([]);
    const both = spellsOf({
      warlock: {
        cantripIds: ['prestidigitation', 'light'],
        preparedIds: ['sleep', 'charm-person'],
      },
    });
    expect(check(warlock, { spells: both }, 'warlock')).toStrictEqual([
      ...only('replacement-limit-exceeded', 'mage-hand', 1),
      ...only('replacement-limit-exceeded', 'hellish-rebuke', 1),
    ]);
  });

  it('are free for a class that changes them when it rests', () => {
    const wizard = makeCharacter({
      classes: [classLevels('wizard', 3)],
      spells: spellsOf({
        wizard: {
          cantripIds: ['light', 'mage-hand', 'fire-bolt'],
          preparedIds: ['shield', 'sleep'],
        },
      }),
    });
    const all = spellsOf({
      wizard: { cantripIds: ['ray-of-frost'], preparedIds: ['magic-missile'] },
    });
    expect(check(wizard, { spells: all }, 'wizard')).toStrictEqual([]);
  });

  it('are none in a limited class the character did not gain a level in', () => {
    const both = makeCharacter({
      classes: [classLevels('warlock', 3), classLevels('wizard', 1)],
      spells: spellsOf({
        warlock: { cantripIds: ['eldritch-blast', 'mage-hand'] },
        wizard: { cantripIds: ['light'] },
      }),
    });
    const swapped = spellsOf({
      warlock: { cantripIds: ['eldritch-blast', 'prestidigitation'] },
      wizard: { cantripIds: ['fire-bolt'] },
    });
    expect(check(both, { spells: swapped }, 'wizard')).toStrictEqual(
      only('replacement-limit-exceeded', 'mage-hand', 0),
    );
    expect(check(both, { spells: swapped }, 'warlock')).toStrictEqual([]);
  });

  it('are not looked at for a class the character did not have', () => {
    expect(check(warlock, { spells: spellsOf({}) }, 'warlock')).toStrictEqual([
      ...only('replacement-limit-exceeded', 'mage-hand', 1),
      ...only('replacement-limit-exceeded', 'hellish-rebuke', 1),
    ]);
    expect(
      check(makeCharacter(), { spells: spellsOf({ wizard: { cantripIds: ['light'] } }) }, 'wizard'),
    ).toStrictEqual([]);
  });
});

describe('the options replaced', () => {
  it('are as many as the feature lets it, from those it had', () => {
    const one: Partial<Character> = {
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['armor-of-shadows', 'eldritch-smite'] },
      },
    };
    expect(check(warlock, one, 'warlock')).toStrictEqual([]);
    const two: Partial<Character> = {
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['eldritch-smite', 'pact-of-the-blade'] },
      },
    };
    expect(check(warlock, two, 'warlock')).toStrictEqual(
      only('replacement-limit-exceeded', 'agonizing-blast', 1),
    );
    expect(check(warlock, { classFeatureChoices: {} }, 'warlock')).toStrictEqual(
      only('replacement-limit-exceeded', 'agonizing-blast', 1),
    );
    expect(
      check(warlock, { classFeatureChoices: { 'warlock-eldritch-invocations': {} } }, 'warlock'),
    ).toStrictEqual(only('replacement-limit-exceeded', 'agonizing-blast', 1));
  });

  it('are free in a feature the rules do not limit', () => {
    const cleric = makeCharacter({
      classes: [classLevels('cleric', 1)],
      classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } },
    });
    expect(
      check(
        cleric,
        { classFeatureChoices: { 'cleric-divine-order': { order: ['thaumaturge'] } } },
        'cleric',
      ),
    ).toStrictEqual([]);
  });

  it('are of the class that gained the level, and no other', () => {
    const both = makeCharacter({
      classes: [classLevels('warlock', 3), classLevels('sorcerer', 1)],
      classFeatureChoices: { 'sorcerer-metamagic': { metamagic: ['quickened-spell'] } },
    });
    expect(
      check(
        both,
        { classFeatureChoices: { 'sorcerer-metamagic': { metamagic: ['twinned-spell'] } } },
        'warlock',
      ),
    ).toStrictEqual([]);
    expect(
      check(
        both,
        { classFeatureChoices: { 'sorcerer-metamagic': { metamagic: ['twinned-spell'] } } },
        'sorcerer',
      ),
    ).toStrictEqual([]);
  });
});

describe('the cantrips an option gives from another list', () => {
  const paladin = makeCharacter({
    classes: [classLevels('paladin', 2)],
    classFeatureChoices: { 'paladin-fighting-style': { style: ['blessed-warrior'] } },
    spells: spellsOf({}, { 'blessed-warrior': ['guidance', 'light'] }),
  });

  it('are replaced one at a level of the class that gives them', () => {
    expect(
      check(
        paladin,
        { spells: spellsOf({}, { 'blessed-warrior': ['guidance', 'sacred-flame'] }) },
        'paladin',
      ),
    ).toStrictEqual([]);
    expect(
      check(
        paladin,
        { spells: spellsOf({}, { 'blessed-warrior': ['resistance', 'sacred-flame'] }) },
        'paladin',
      ),
    ).toStrictEqual(only('replacement-limit-exceeded', 'light', 1));
    expect(check(paladin, { spells: spellsOf({}) }, 'paladin')).toStrictEqual(
      only('replacement-limit-exceeded', 'light', 1),
    );
  });

  it('are not replaced in a level of another class', () => {
    expect(
      check(
        paladin,
        { spells: spellsOf({}, { 'blessed-warrior': ['guidance', 'sacred-flame'] }) },
        'fighter',
      ),
    ).toStrictEqual(only('replacement-limit-exceeded', 'light', 0));
  });

  it('are limited by the class of the option that gave them, among those of several', () => {
    const both = makeCharacter({
      classes: [classLevels('paladin', 2), classLevels('ranger', 2)],
      classFeatureChoices: {
        'paladin-fighting-style': { style: ['blessed-warrior'] },
        'ranger-fighting-style': { style: ['druidic-warrior'] },
      },
      spells: spellsOf(
        {},
        {
          'blessed-warrior': ['guidance', 'light'],
          'druidic-warrior': ['druidcraft', 'message'],
        },
      ),
    });
    const swapped = spellsOf(
      {},
      { 'blessed-warrior': ['guidance', 'light'], 'druidic-warrior': ['druidcraft', 'shillelagh'] },
    );
    expect(check(both, { spells: swapped }, 'ranger')).toStrictEqual([]);
    expect(check(both, { spells: swapped }, 'paladin')).toStrictEqual(
      only('replacement-limit-exceeded', 'message', 0),
    );
  });

  it('are none to replace when the option that gave them is gone', () => {
    const gone = makeCharacter({
      classes: [classLevels('paladin', 2)],
      spells: spellsOf({}, { 'blessed-warrior': ['guidance', 'light'] }),
    });
    expect(check(gone, { spells: spellsOf({}) }, 'paladin')).toStrictEqual([
      ...only('replacement-limit-exceeded', 'guidance', 0),
      ...only('replacement-limit-exceeded', 'light', 0),
    ]);
  });
});

describe('the spellbook replaced', () => {
  const book = makeCharacter({
    classes: [classLevels('wizard', 1)],
    spells: spellsOf({ wizard: { spellbookIds: ['shield', 'sleep'] } }),
  });

  it('only grows: every spell of it stays, whatever else is added', () => {
    expect(
      check(
        book,
        { spells: spellsOf({ wizard: { spellbookIds: ['shield', 'sleep', 'web'] } }) },
        'wizard',
      ),
    ).toStrictEqual([]);
    expect(
      check(book, { spells: spellsOf({ wizard: { spellbookIds: ['shield', 'web'] } }) }, 'wizard'),
    ).toStrictEqual(only('spellbook-not-kept', 'sleep'));
    expect(check(book, { spells: spellsOf({}) }, 'wizard')).toStrictEqual([
      ...only('spellbook-not-kept', 'shield'),
      ...only('spellbook-not-kept', 'sleep'),
    ]);
  });

  it('is kept in a class that gained no level, too', () => {
    expect(
      check(book, { spells: spellsOf({ wizard: { spellbookIds: ['shield'] } }) }, 'fighter'),
    ).toStrictEqual(only('spellbook-not-kept', 'sleep'));
  });
});

describe('the classes that gained no level', () => {
  it('are free where the rules leave it free, and bound where they limit it', () => {
    const prepared = makeCharacter({
      classes: [classLevels('wizard', 1), classLevels('cleric', 1)],
      spells: spellsOf({
        wizard: { preparedIds: ['shield'], spellbookIds: ['shield', 'sleep'] },
        cleric: { preparedIds: ['bless'] },
      }),
    });
    const changed = spellsOf({
      wizard: { preparedIds: ['sleep'], spellbookIds: ['shield', 'sleep'] },
      cleric: { preparedIds: ['bless'] },
    });
    expect(check(prepared, { spells: changed }, 'cleric')).toStrictEqual([]);
    const sorcerer = makeCharacter({
      classes: [classLevels('wizard', 1), classLevels('sorcerer', 1)],
      spells: spellsOf({ sorcerer: { preparedIds: ['shield'] } }),
    });
    expect(
      check(sorcerer, { spells: spellsOf({ sorcerer: { preparedIds: ['sleep'] } }) }, 'wizard'),
    ).toStrictEqual(only('replacement-limit-exceeded', 'shield', 0));
    expect(
      check(sorcerer, { spells: spellsOf({ sorcerer: { preparedIds: ['sleep'] } }) }, 'sorcerer'),
    ).toStrictEqual([]);
  });
});

describe('the spells of Magic Initiate replaced', () => {
  const initiate = (spellIds: string[], cantripIds = ['fire-bolt', 'mage-hand']) =>
    ({ kind: 'spells', listClassId: 'wizard', abilityId: 'int', cantripIds, spellIds }) as const;
  const origin = makeCharacter({
    backgroundId: 'sage',
    originFeats: { background: initiate(['shield']), species: null },
  });

  it('are one at each level, of the origin feats', () => {
    const changed = (choices: ReturnType<typeof initiate>) =>
      check(origin, { originFeats: { background: choices, species: null } }, 'fighter');
    expect(changed(initiate(['sleep']))).toStrictEqual([]);
    expect(changed(initiate(['shield'], ['fire-bolt', 'light']))).toStrictEqual([]);
    expect(changed(initiate(['sleep'], ['fire-bolt', 'light']))).toStrictEqual(
      only('replacement-limit-exceeded', 'shield', 1),
    );
  });

  it('are one at each level, of the feats a class gave', () => {
    const taken = makeCharacter({
      feats: [feat('magic-initiate', { choices: initiate(['shield']) })],
    });
    const swap = (choices: ReturnType<typeof initiate>) =>
      check(taken, { feats: [feat('magic-initiate', { choices })] }, 'fighter');
    expect(swap(initiate(['sleep']))).toStrictEqual([]);
    expect(swap(initiate(['sleep'], ['light', 'prestidigitation']))).toStrictEqual([
      ...only('replacement-limit-exceeded', 'mage-hand', 1),
      ...only('replacement-limit-exceeded', 'shield', 1),
    ]);
  });

  it('are none of the proficiencies of Skilled', () => {
    const skills = (skillIds: string[]) =>
      ({ kind: 'proficiencies', skillIds, toolIds: [] }) as const;
    const skilled = makeCharacter({
      feats: [feat('skilled', { choices: skills(['arcana', 'nature', 'religion']) })],
    });
    expect(
      check(
        skilled,
        { feats: [feat('skilled', { choices: skills(['arcana', 'nature', 'history']) })] },
        'fighter',
      ),
    ).toStrictEqual(only('replacement-limit-exceeded', 'religion', 0));
  });
});

describe('the fighting styles replaced', () => {
  const styled = (featIds: string[]) =>
    makeCharacter({
      classes: [classLevels('fighter', 3)],
      feats: featIds.map((featId) => feat(featId)),
    });
  const afterwards = (featIds: string[]) => ({ feats: featIds.map((featId) => feat(featId)) });

  it('are one at a fighter level', () => {
    const before = styled(['defense', 'archery']);
    expect(
      check(before, afterwards(['great-weapon-fighting', 'archery']), 'fighter'),
    ).toStrictEqual([]);
    expect(
      check(before, afterwards(['two-weapon-fighting', 'great-weapon-fighting']), 'fighter'),
    ).toStrictEqual(only('replacement-limit-exceeded', 'archery', 1));
  });

  it('are none at the level of another class', () => {
    expect(check(styled(['defense']), afterwards(['archery']), 'wizard')).toStrictEqual(
      only('replacement-limit-exceeded', 'defense', 0),
    );
    expect(check(styled(['defense']), afterwards(['archery']), 'paladin')).toStrictEqual(
      only('replacement-limit-exceeded', 'defense', 0),
    );
  });

  it('are not looked for in the feats of another category', () => {
    const asi = makeCharacter({ feats: [feat('alert')] });
    expect(check(asi, afterwards(['archery']), 'wizard')).toStrictEqual([]);
  });
});
