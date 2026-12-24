import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { NETWORK_MESSAGE } from '../../../src/application/auth/messages';
import type { HomebrewGrant } from '../../../src/application/campaign/HomebrewGrants';
import type { CharacterRuling } from '../../../src/application/campaign/HomebrewRulings';
import type { Services } from '../../../src/application/services';
import { DEFAULT_TABLE_SETTINGS, type GmMode } from '../../../src/domain/campaign/tableSettings';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SheetPanel } from '../../../src/ui/table/SheetPanel';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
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
  listed = true,
  given = [] as readonly HomebrewGrant[],
  own = true,
  items = [cloak],
  dossier = { ok: true, value: null } as Awaited<ReturnType<Services['dossiers']['load']>>,
} = {}) {
  const store = createFakeCharacterStore();
  const characters = store.as('ana');
  await characters.create(
    fighterCharacter({ id: KAELA, name: 'Kaela', ...(items.length ? { homebrew: items } : {}) }),
    'srd-5.2',
  );
  const decisions = createFakeHomebrew(rulings, given);
  if (failing) decisions.fail('network');
  const campaigns = {
    getSettings: async () => ({ ok: true, value: { ...DEFAULT_TABLE_SETTINGS, gmMode } }),
    listMine: async () =>
      named
        ? {
            ok: true,
            value: [
              { id: 't0', title: 'Otra' },
              ...(listed ? [{ id: 't1', title: 'La mina', kind: 'campaign' }] : []),
            ],
          }
        : { ok: false, error: 'network' },
  };
  const onSaved = vi.fn();
  render(
    <ServicesProvider
      services={
        {
          characters,
          campaigns,
          illustrations: createContentIllustrations(),
          homebrew: decisions,
          dossiers: { load: async (id: string) => (id === 't1' ? dossier : null) },
          profiles: createFakeProfiles(),
          tableEvents: createFakeTableEvents(),
        } as unknown as Services
      }
    >
      <SheetPanel
        target={{ kind: 'character', characterId: KAELA, label: 'Kaela', own }}
        back={null}
        campaignId="t1"
        rests={false}
        onSaved={onSaved}
      />
    </ServicesProvider>,
  );
  await screen.findByRole('heading', { name: 'Kaela' });
  return { decisions, onSaved, stored: () => characters.get(KAELA) };
}

const make = async (opener = 'Crear algo nuevo') => {
  fireEvent.click(await screen.findByRole('button', { name: opener }));
  fill();
};

const fill = () => {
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

  test.each([{ named: false }, { listed: false }])(
    'comes from the campaign though its name cannot be read: %o',
    async (campaign) => {
      await open({ items: [], ...campaign });
      await make();
      expect(await screen.findByText(/^En «Esta campaña», el /)).toBeTruthy();
    },
  );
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
    expect(screen.queryByText(/^No he podido comprobar qué/)).toBeNull();
  });
});

describe('what the game master gives', () => {
  const GIVE = 'Crear algo para Kaela';
  const boots = homebrew({
    id: 'boots',
    name: 'Botas del cobarde',
    madeBy: 'Nora',
    cost: 'Tiemblas',
    uses: { kind: 'daily', spent: false },
  });
  const gift = { id: 'g1', item: boots };

  test('is made on the sheet of a player, and waits for them there', async () => {
    const { decisions } = await open({ own: false });
    await make(GIVE);
    const said = await screen.findByText('Colmillo espera en la ficha de Kaela, en «Creaciones».');
    expect(document.activeElement).toBe(said);
    expect(decisions.given[0]?.item).toMatchObject({
      name: 'Colmillo',
      madeBy: 'Ane',
      origin: { kind: 'campaign', campaignId: 't1', campaignName: 'La mina' },
    });
    expect(screen.getByRole('button', { name: GIVE })).toBeTruthy();
  });

  test('is given once, however many times it is asked while it is sent', async () => {
    const { decisions } = await open({ own: false });
    await make(GIVE);
    fireEvent.click(screen.getByRole('button', { name: 'Crear' }));
    await screen.findByText(/^Colmillo espera en la ficha/);
    expect(decisions.given).toHaveLength(1);
    await make(GIVE);
    await waitFor(() => expect(decisions.given).toHaveLength(2));
  });

  describe('may start from a treasure of the dossier', () => {
    const TREASURES = 'Partir de un tesoro del dosier';
    const treasure = { id: 't1', name: 'Corona rota', where: 'La cripta', notes: 'Está maldita' };
    const plain = { ...treasure, id: 't2', name: 'Copa', notes: '' };
    const start = async () => fireEvent.click(await screen.findByRole('button', { name: GIVE }));
    const choose = (id: string) =>
      fireEvent.change(screen.getByLabelText(TREASURES), { target: { value: id } });
    const name = () => screen.getByLabelText<HTMLInputElement>('Nombre de la creación').value;

    test('with its name, and the notes for the game master alone', async () => {
      const treasures = [treasure, plain];
      const { decisions } = await open({
        own: false,
        dossier: {
          ok: true,
          value: { dossier: makeDossier({ scenes: [], treasures }), version: 1 },
        },
      });
      await start();
      await screen.findByLabelText(TREASURES);
      expect(screen.queryByText(/^Tus notas/)).toBeNull();
      choose('t2');
      expect(name()).toBe('Copa');
      expect(screen.queryByText(/^Tus notas/)).toBeNull();
      choose('t1');
      expect(name()).toBe('Corona rota');
      expect(screen.getByText('Tus notas, que solo ves tú: Está maldita')).toBeTruthy();
      choose('');
      expect(name()).toBe('Corona rota');
      expect(screen.queryByText(/^Tus notas/)).toBeNull();
      choose('t1');
      fill();
      await screen.findByText(/espera en la ficha de Kaela/);
      expect(JSON.stringify(decisions.given)).not.toContain('maldita');
    });

    test('unless there are none, or they cannot be read, which is said', async () => {
      const none = /^No he podido leer los tesoros/;
      await open({ own: false });
      await start();
      await act(async () => {});
      expect(screen.queryByLabelText(TREASURES)).toBeNull();
      expect(screen.queryByText(none)).toBeNull();
      for (const dossier of [
        { ok: false, error: 'network' },
        { ok: true, value: { dossier: null, version: 3 } },
      ] as const) {
        cleanup();
        await open({ own: false, dossier });
        await start();
        expect(await screen.findByText(none)).toBeTruthy();
        expect(screen.queryByLabelText(TREASURES)).toBeNull();
      }
    });
  });

  test('is only for a person who runs the table: the AI makes its own', async () => {
    await open({ own: false, gmMode: 'ia' });
    await act(() => new Promise<void>((done) => setTimeout(done, 100)));
    expect(screen.queryByRole('button', { name: GIVE })).toBeNull();
  });

  test('keeps what was filled in when it cannot be given, and can be left', async () => {
    const { decisions } = await open({ own: false });
    await screen.findByRole('button', { name: GIVE });
    decisions.fail('too_many');
    await make(GIVE);
    expect(await screen.findByText(/^Ya tiene demasiadas cosas por coger/)).toBeTruthy();
    expect(screen.getByDisplayValue('Colmillo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('button', { name: GIVE })).toBeTruthy();
  });

  test('can be given again after it could not be', async () => {
    const { decisions } = await open({ own: false });
    await screen.findByRole('button', { name: GIVE });
    decisions.fail('network');
    await make(GIVE);
    await screen.findByText(NETWORK_MESSAGE);
    decisions.fail(null);
    fireEvent.click(screen.getByRole('button', { name: 'Crear' }));
    await screen.findByText(/^Colmillo espera en la ficha/);
    expect(decisions.given).toHaveLength(1);
  });

  test('is not for the own sheet, nor shown to who only reads it', async () => {
    await open({ given: [gift] });
    await screen.findByRole('button', { name: 'Coger Botas del cobarde' });
    expect(screen.queryByRole('button', { name: GIVE })).toBeNull();
    cleanup();
    await open({ given: [gift], own: false });
    await screen.findByRole('button', { name: GIVE });
    // Long enough for the effects of the sheet to have asked, had they to.
    await act(() => new Promise<void>((done) => setTimeout(done, 100)));
    expect(screen.queryByRole('list', { name: 'Te entregan' })).toBeNull();
  });

  test('is taken, and stops waiting only once the sheet that has it is saved', async () => {
    const { decisions, onSaved, stored } = await open({ given: [gift] });
    const close = vi.spyOn(decisions, 'close');
    const list = within(await screen.findByRole('list', { name: 'Te entregan' }));
    expect(list.getByRole('heading', { name: 'Nora te entrega: Botas del cobarde' })).toBeTruthy();
    expect(list.getByText('+1 al ataque y al daño')).toBeTruthy();
    expect(list.getByText('A cambio: Tiemblas')).toBeTruthy();
    fireEvent.click(list.getByRole('button', { name: 'Coger Botas del cobarde' }));
    const said = await screen.findByText(/^Has cogido Botas del cobarde\. Guarda la ficha/);
    expect(document.activeElement).toBe(said);
    expect(screen.queryByRole('list', { name: 'Te entregan' })).toBeNull();
    expect(decisions.given).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Guardar/ }));
    await waitFor(() => expect(decisions.given).toHaveLength(0));
    const saved = await stored();
    expect(onSaved.mock.calls).toStrictEqual([[saved.ok && saved.value?.updatedAt]]);
    expect(saved.ok && saved.value?.character.homebrew?.map(({ id }) => id)).toContain('boots');
    fireEvent.click(screen.getByRole('button', { name: 'Gastar un uso de Botas del cobarde' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Guardar/ }));
    await waitFor(async () => {
      const again = await stored();
      expect(
        again.ok && again.value?.character.homebrew?.find(({ id }) => id === 'boots')?.uses,
      ).toMatchObject({ spent: true });
    });
    await act(() => new Promise<void>((done) => setTimeout(done, 100)));
    expect(close).toHaveBeenCalledTimes(1);
  });

  test('says how many uses it has, and nothing of a price it does not have', async () => {
    const potion = homebrew({
      id: 'potion',
      name: 'Caldo',
      uses: { kind: 'charges', maximum: 2, left: 2, whenSpent: 'gone' },
    });
    const charm = homebrew({ id: 'charm', name: 'Amuleto' });
    await open({
      given: [
        { id: 'g2', item: potion },
        { id: 'g3', item: charm },
      ],
    });
    const list = within(await screen.findByRole('list', { name: 'Te entregan' }));
    expect(list.getByText('Cargas: 2 de 2. Al gastarse, desaparece.')).toBeTruthy();
    expect(list.queryByText(/^A cambio/)).toBeNull();
    const plain = list.getByRole('heading', { name: /te entrega: Amuleto$/ }).closest('li');
    expect(plain?.querySelectorAll('.sheet-homebrew-meta')).toHaveLength(1);
  });

  test('can be refused, unless it does not get through', async () => {
    const { decisions } = await open({ given: [gift] });
    const refuse = await screen.findByRole('button', { name: 'No coger Botas del cobarde' });
    decisions.fail('network');
    fireEvent.click(refuse);
    expect(await screen.findByText(/^No se ha podido rechazar/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Te entregan' })).toBeTruthy();
    decisions.fail(null);
    fireEvent.click(refuse);
    expect(await screen.findByText('No has cogido Botas del cobarde.')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Te entregan' })).toBeNull();
    expect(decisions.given).toHaveLength(0);
  });

  test('says so when it cannot be read', async () => {
    await open({ failing: true });
    expect(await screen.findByText('No he podido comprobar si te han dado algo.')).toBeTruthy();
  });
});
