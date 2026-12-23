import { expect, test } from 'vitest';
import { MAX_CONCEPT_LENGTH } from '../../../src/domain/campaign/companion/companionRequest';
import { MAX_CHARACTER_LEVEL } from '../../../src/domain/campaign/dossier/draftRequest';
import { parseCompanionDraftBody } from '../../../src/server/ai/companionDraftBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';
const draft = { campaignId: ID, concept: ' Una arquera. ', level: 1 };
const read = { campaignId: ID.toLowerCase(), concept: 'Una arquera.', level: 1 };

test('a companion is asked for with an idea and a level, and has no say on the rules', () => {
  expect(parseCompanionDraftBody({ ...draft, profileId: 'otro' })).toStrictEqual(read);
  const most = { concept: '🐸'.repeat(MAX_CONCEPT_LENGTH), level: MAX_CHARACTER_LEVEL };
  expect(parseCompanionDraftBody({ ...draft, ...most })).toMatchObject(most);
  expect(
    slipsThrough(parseCompanionDraftBody, draft, {
      campaignId: ['x'],
      concept: [' ', undefined, 'a'.repeat(MAX_CONCEPT_LENGTH + 1)],
      level: [0, MAX_CHARACTER_LEVEL + 1, undefined],
    }),
  ).toStrictEqual([]);
});
