import { describe, expect, test } from 'vitest';
import { identityOf, LOST_NAME } from '../../../../src/application/character/sheet/identity';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const source = {
  classes: [{ classId: 'fighter', level: 2 }],
  speciesId: 'human',
  backgroundId: 'soldier',
  gender: 'feminine' as const,
};

describe('identityOf', () => {
  test('names the class, species and background in the gender of the character', () => {
    expect(identityOf(source, profile)).toStrictEqual({
      level: 2,
      line: 'Guerrera · Humana · Soldado',
    });
    expect(identityOf({ ...source, gender: 'masculine' }, profile).line).toBe(
      'Guerrero · Humano · Soldado',
    );
    expect(identityOf({ ...source, gender: 'neutral' }, profile).line).toBe(
      'Guerrere · Humane · Soldado',
    );
  });

  test('never shows an id the profile no longer has', () => {
    expect(
      identityOf(
        {
          ...source,
          classes: [{ classId: 'artificer', level: 1 }],
          speciesId: 'x',
          backgroundId: 'y',
        },
        profile,
      ),
    ).toStrictEqual({ level: 1, line: `${LOST_NAME} · ${LOST_NAME} · ${LOST_NAME}` });
  });
});
