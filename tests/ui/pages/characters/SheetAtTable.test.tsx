import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type { StoredCharacter } from '../../../../src/application/character/CharacterRepository';
import type { Services } from '../../../../src/application/services';
import type { HomebrewOrigin } from '../../../../src/domain/character/Homebrew';
import { createContentIllustrations } from '../../../../src/infrastructure/assets/contentIllustrations';
import { type SheetMode, SheetView } from '../../../../src/ui/pages/characters/sheet/SheetView';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { srdProfile } from '../../../domain/character/characterFixtures';
import { createFakeAssetGatewayStore } from '../../../fakes/fakeAssetGateway';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
import { createFakeHomebrew } from '../../../fakes/fakeHomebrew';
import { createFakeUploads } from '../../../fakes/fakeUploads';
import { fighter, USER } from './sheetHarness';

afterEach(cleanup);

async function open(mode: SheetMode, xp: number, origin?: HomebrewOrigin) {
  const files = createFakeAssetGatewayStore();
  const repository = createFakeCharacterStore().as(USER);
  const character = fighter(xp);
  await repository.create(character, 'srd-5.2');
  const found = await repository.get(character.id);
  const stored = (found as { value: StoredCharacter }).value;
  render(
    <ServicesProvider
      services={
        {
          characters: repository,
          illustrations: createContentIllustrations(),
          homebrew: createFakeHomebrew(),
          assets: files.as('ana'),
          uploads: createFakeUploads(files, 'ana'),
        } as unknown as Services
      }
    >
      <SheetView
        profile={await srdProfile()}
        stored={stored}
        repository={repository}
        reload={() => undefined}
        reloaded={false}
        mode={mode}
        {...(origin ? { origin } : {})}
      />
    </ServicesProvider>,
  );
  return screen.queryByRole('link', { name: 'Subir de nivel' });
}

test('at the table the owner is offered the next level once the experience is there', async () => {
  const link = await open('table', 300);
  expect(link?.getAttribute('href')).toMatch(/\/personajes\/.+\/subir$/);
  expect(screen.queryByText('Añadir experiencia')).toBeNull();
});

test('at the table of a campaign, the link remembers which one to come back to', async () => {
  const link = await open('table', 300, {
    kind: 'campaign',
    campaignId: 'c1',
    campaignName: 'La cripta',
  });
  expect(link?.getAttribute('href')).toMatch(/\/subir\?mesa=c1$/);
});

test('nothing is said of it before, nor to the game master who reads the sheet', async () => {
  expect(await open('table', 299)).toBeNull();
  cleanup();
  expect(await open('viewing', 300)).toBeNull();
});
