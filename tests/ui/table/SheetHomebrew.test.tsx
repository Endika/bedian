import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { CharacterRuling } from '../../../src/application/campaign/HomebrewRulings';
import type { Services } from '../../../src/application/services';
import { DEFAULT_TABLE_SETTINGS, type GmMode } from '../../../src/domain/campaign/tableSettings';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SheetPanel } from '../../../src/ui/table/SheetPanel';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeHomebrew } from '../../fakes/fakeHomebrew';
import { createFakeProfiles } from '../../fakes/fakeProfiles';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

afterEach(cleanup);

const KAELA = 'd0000000-0000-4000-8000-000000000001';
const cloak = homebrew({
  name: 'Capa de escarcha',
  baseItemId: 'rope',
  effects: [{ kind: 'armor-class', bonus: 3 }],
});
const ruling = (verdict: 'accepted' | 'plain'): CharacterRuling => ({
  characterId: KAELA,
  itemId: cloak.id,
  content: homebrewContent(cloak),
  verdict,
});

const armorClass = () =>
  Number(screen.getByText('Clase de armadura').parentElement?.textContent?.match(/\d+/)?.[0]);

async function open({
  rulings = [] as readonly CharacterRuling[],
  gmMode = 'humano' as GmMode,
  failing = false,
  named = true,
  items = [cloak],
} = {}) {
  const store = createFakeCharacterStore();
  const characters = store.as('ana');
  await characters.create(
    fighterCharacter({ id: KAELA, name: 'Kaela', ...(items.length ? { homebrew: items } : {}) }),
    'srd-5.2',
  );
  const decisions = createFakeHomebrew(rulings);
  if (failing) decisions.fail('network');
  const campaigns = {
    getSettings: async () => ({ ok: true, value: { ...DEFAULT_TABLE_SETTINGS, gmMode } }),
    listMine: async () =>
      named
        ? {
            ok: true,
            value: [
              { id: 't0', title: 'Otra' },
              { id: 't1', title: 'La mina', kind: 'campaign' },
            ],
          }
        : { ok: false, error: 'network' },
  };
  render(
    <ServicesProvider
      services={
        {
          characters,
          campaigns,
          homebrew: decisions,
          profiles: createFakeProfiles(),
          tableEvents: createFakeTableEvents(),
        } as unknown as Services
      }
    >
      <SheetPanel
        target={{ kind: 'character', characterId: KAELA, label: 'Kaela', own: true }}
        back={null}
        campaignId="t1"
        rests={false}
      />
    </ServicesProvider>,
  );
  await screen.findByRole('heading', { name: 'Kaela' });
}

const make = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Crear algo nuevo' }));
  const type = (label: string, value: string) =>
    fireEvent.input(screen.getByLabelText(label), { target: { value } });
  const pick = (label: string, option: string) => {
    const select = screen.getByLabelText(label);
    const { value } = within(select).getByRole<HTMLOptionElement>('option', { name: option });
    fireEvent.change(select, { target: { value } });
  };
  type('Nombre de la creación', 'Colmillo');
  type('Buscar el objeto del que parte', 'Cimitarra');
  pick('De qué objeto parte', 'Cimitarra');
  type('Quién lo creó', 'Ane');
  pick('Añadir un efecto', 'Mejor ataque y daño');
  fireEvent.click(screen.getByRole('button', { name: 'Añadir este efecto' }));
  fireEvent.click(screen.getByRole('button', { name: 'Crear' }));
  await screen.findByRole('heading', { name: 'Colmillo' });
};

describe('what is made on a sheet open at a table', () => {
  test('is not decided by what was said of another character', async () => {
    await open({ rulings: [{ ...ruling('accepted'), characterId: 'somebody-else' }] });
    expect(await screen.findByText(/^Falta el visto bueno del máster/)).toBeTruthy();
  });

  test('says it comes from that campaign, and waits for its game master though it fits', async () => {
    await open({ items: [] });
    await make();
    expect(await screen.findByText(/^En «La mina», el /)).toBeTruthy();
    expect(await screen.findByText(/^Falta el visto bueno del máster/)).toBeTruthy();
  });

  test('comes from the campaign though its name cannot be read', async () => {
    await open({ items: [], named: false });
    await make();
    expect(screen.getByText(/^En «Esta campaña», el /)).toBeTruthy();
  });
});

describe('the homebrew items of a sheet open at a table', () => {
  test('wait for the game master, and meanwhile give nothing', async () => {
    await open();
    expect(await screen.findByText(/^Falta el visto bueno del máster/)).toBeTruthy();
    const plain = armorClass();
    cleanup();
    await open({ rulings: [ruling('accepted')] });
    await waitFor(() => expect(armorClass()).toBe(plain + 3));
    expect(screen.queryByText(/visto bueno/)).toBeNull();
  });

  test('say they are plain when that was decided, and with the AI as game master', async () => {
    await open({ rulings: [ruling('plain')] });
    expect(await screen.findByText('En esta mesa cuenta como un objeto normal.')).toBeTruthy();
    cleanup();
    await open({ rulings: [ruling('accepted')], gmMode: 'ia' });
    expect(await screen.findByText('En esta mesa cuenta como un objeto normal.')).toBeTruthy();
  });

  test('say so when the decisions cannot be read, only for who has any', async () => {
    await open({ failing: true });
    expect(await screen.findByText(/^No he podido comprobar qué creaciones/)).toBeTruthy();
    cleanup();
    await open({ failing: true, items: [] });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/^No he podido comprobar/)).toBeNull();
  });
});
