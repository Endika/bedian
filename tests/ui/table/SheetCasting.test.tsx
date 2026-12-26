import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import { DEFAULT_TABLE_SETTINGS, type GmMode } from '../../../src/domain/campaign/tableSettings';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SheetPanel } from '../../../src/ui/table/SheetPanel';
import { classLevels, makeCharacter } from '../../domain/character/characterFixtures';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeHomebrew } from '../../fakes/fakeHomebrew';
import { createFakeProfiles } from '../../fakes/fakeProfiles';
import { createFakeRest } from '../../fakes/fakeRest';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

afterEach(cleanup);

const KAELA = 'd0000000-0000-4000-8000-000000000001';

async function open({ gmMode = 'humano' as GmMode, own = true } = {}) {
  const characters = createFakeCharacterStore().as('ana');
  await characters.create(
    makeCharacter({
      id: KAELA,
      name: 'Kaela',
      classes: [classLevels('wizard', 3)],
      spells: {
        byClass: {
          wizard: { cantripIds: ['fire-bolt'], preparedIds: ['web'], spellbookIds: ['shield'] },
        },
        bonusCantripIds: {},
      },
    }),
    'srd-5.2',
  );
  const rest = createFakeRest();
  const services = {
    characters,
    rest,
    campaigns: {
      getSettings: async () => ({ ok: true, value: { ...DEFAULT_TABLE_SETTINGS, gmMode } }),
      listMine: async () => ({ ok: true, value: [] }),
    },
    illustrations: createContentIllustrations(),
    homebrew: createFakeHomebrew([], []),
    dossiers: { load: async () => ({ ok: true, value: null }) },
    profiles: createFakeProfiles(),
    tableEvents: createFakeTableEvents(),
  } as unknown as Services;
  render(
    <ServicesProvider services={services}>
      <SheetPanel
        target={{ kind: 'character', characterId: KAELA, label: 'Kaela', own }}
        back={null}
        campaignId="t1"
        rests={false}
      />
    </ServicesProvider>,
  );
  await screen.findByRole('heading', { name: 'Kaela' });
  return { rest };
}

const WEB = 'Lanzar con nivel 2: Telaraña';
const button = () => screen.findByRole<HTMLButtonElement>('button', { name: WEB, hidden: true });
const buttons = () => screen.queryAllByRole('button', { name: /^Lanzar/, hidden: true });

describe('casting from the sheet at a table that a person runs', () => {
  test('is offered only for what can be cast now, and says that it is done', async () => {
    const { rest } = await open();
    fireEvent.click(await button());
    const note = await screen.findByText('Has lanzado Telaraña.');
    const sheet = await screen.findByRole('heading', { name: 'Kaela' });
    expect(note.compareDocumentPosition(sheet)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(rest.casts).toMatchObject([
      { campaignId: 't1', characterId: KAELA, spellId: 'web', level: 2 },
    ]);
    await button();
    expect(buttons()).toHaveLength(1);
  });

  test('is asked for again with the same key when it may have been done, and with another when not', async () => {
    const { rest } = await open();
    rest.castFailure = 'network';
    fireEvent.click(await button());
    await screen.findByRole('alert');
    rest.castFailure = 'no_slots_left';
    fireEvent.click(await button());
    expect(await screen.findByText('No quedan espacios de ese nivel.')).toBeTruthy();
    fireEvent.click(await button());
    await waitFor(() => expect(rest.casts).toHaveLength(3));
    const keys = rest.casts.map(({ requestKey }) => requestKey);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[1]).not.toBe(keys[2]);
  });

  test('waits for the changes of the sheet to be saved', async () => {
    await open();
    await button();
    fireEvent.click(screen.getByRole('button', { name: 'Gastar un espacio: Nivel 1' }));
    expect((await button()).disabled).toBe(true);
    expect(
      screen.getByText('Guarda los cambios de la ficha para poder lanzar conjuros.'),
    ).toBeTruthy();
  });

  test.each([{ gmMode: 'ia' as const }, { own: false }])(
    'is not offered where the AI runs it, nor on the sheet of another: %o',
    async (options) => {
      await open(options);
      await screen.findByText('Telaraña');
      expect(buttons()).toHaveLength(0);
    },
  );
});
