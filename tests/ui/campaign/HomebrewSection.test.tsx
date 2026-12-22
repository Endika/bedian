import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { NETWORK_MESSAGE } from '../../../src/application/auth/messages';
import type { CharacterRuling } from '../../../src/application/campaign/HomebrewRulings';
import { DEFAULT_TABLE_SETTINGS, type GmMode } from '../../../src/domain/campaign/tableSettings';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeHomebrew } from '../../fakes/fakeHomebrew';
import { makeSeatFixture } from '../../fakes/seatFixture';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const GM = 'user-ana@example.com';
const PLAYER = 'user-ben@example.com';
const KAELA = 'd0000000-0000-4000-8000-000000000001';
const TITLE = 'Creaciones por revisar';

const strong = homebrew({
  id: 'b1000000-0000-4000-8000-000000000002',
  name: 'Mazo del trueno',
  effects: [{ kind: 'attack', bonus: 9 }],
  cost: 'Se oye a una legua',
  uses: { kind: 'daily', spent: false },
});
const accepted: CharacterRuling = {
  characterId: KAELA,
  itemId: strong.id,
  content: homebrewContent(strong),
  verdict: 'accepted',
};

async function open({
  items = [homebrew(), strong] as readonly HomebrewItem[] | ((id: string) => HomebrewItem[]) | null,
  rulings = [] as readonly CharacterRuling[],
  gmMode = 'humano' as GmMode,
  as = GM,
  seated = true,
  unreadable = false,
  failing = false,
} = {}) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123', 'ben@example.com': 'secret123' });
  await auth.signIn(as.replace('user-', ''), 'secret123');
  const fixture = makeSeatFixture();
  const id = await fixture.campaign(GM);
  const gm = fixture.campaigns.as(GM);
  await gm.setTableSettings(id, { ...DEFAULT_TABLE_SETTINGS, gmMode });
  const player = fixture.characters.as(PLAYER);
  const brought = typeof items === 'function' ? items(id) : items;
  await player.create(
    fighterCharacter({ id: KAELA, name: 'Kaela', ...(brought ? { homebrew: brought } : {}) }),
    'srd-5.2',
  );
  const seats = fixture.seats.as(GM);
  const [first] = fixture.seats.rows(id);
  const seatId = first?.id ?? ((await seats.addSeat(id, 'player')) as { value: string }).value;
  const invited = await seats.createInvite(seatId);
  if (!invited.ok) throw new Error('no invitation');
  await fixture.seats.as(PLAYER).acceptInvite(invited.value);
  if (seated) await seats.assignCharacter(seatId, KAELA);
  const decisions = createFakeHomebrew(rulings);
  if (failing) decisions.fail('network');
  const characters = fixture.characters.as(as);
  renderApp(`/bedian/campanas/${id}`, {
    auth,
    campaigns: fixture.campaigns.as(as),
    seats: fixture.seats.as(as),
    characters: unreadable
      ? { ...characters, getInParty: async () => ({ ok: false, error: 'invalid' }) }
      : characters,
    homebrew: decisions,
  });
  await screen.findByRole('heading', { name: 'Plazas' });
  return { decisions };
}

const section = async () => within(await screen.findByRole('region', { name: TITLE }));
/** Lets every reading behind the section end before saying it is not there. */
const noSection = async () => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(screen.queryByRole('region', { name: TITLE })).toBeNull();
};

describe('what waits for the game master', () => {
  test('shows whose it is, all it does and why it needs a decision, and leaves out what already counts', async () => {
    await open();
    const view = await section();
    expect(view.getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(view.queryByRole('heading', { name: 'Cimitarra de escamas' })).toBeNull();
    const item = view.getByRole('heading', { name: 'Mazo del trueno' }).closest('li');
    expect(item?.textContent).toContain('de Kaela');
    expect(item?.textContent).toContain('+9 al ataque y al daño');
    expect(item?.textContent).toContain('A cambio: Se oye a una legua');
    expect(item?.textContent).toContain('Una vez al día.');
    expect(item?.textContent).toContain('Para vengar al pueblo');
    expect(item?.textContent).toContain(
      'Supera lo que las reglas dan a un personaje de su nivel. Hasta que decidas, en esta mesa cuenta como un objeto normal.',
    );
  });

  test('accepting it says so and leaves only the way back', async () => {
    const { decisions } = await open();
    const view = await section();
    fireEvent.click(view.getByRole('button', { name: 'Aceptar Mazo del trueno de Kaela' }));
    const status = await view.findByText('Mazo del trueno ya cuenta en esta mesa.');
    expect(document.activeElement).toBe(status);
    expect(decisions.rulings).toStrictEqual([accepted]);
    expect(view.getByText(/La has aceptado: cuenta con todo lo que hace/)).toBeTruthy();
    expect(view.queryByRole('button', { name: /^Aceptar/ })).toBeNull();
    fireEvent.click(
      view.getByRole('button', { name: 'Dejar como normal Mazo del trueno de Kaela' }),
    );
    await view.findByText('Mazo del trueno es un objeto normal en esta mesa.');
    expect(decisions.rulings).toStrictEqual([{ ...accepted, verdict: 'plain' }]);
    expect(view.queryByRole('button', { name: /^Dejar/ })).toBeNull();
    expect(view.getByRole('button', { name: /^Aceptar/ })).toBeTruthy();
  });

  test('a spell says how it is cast, and is a plain spell when it is left so', async () => {
    const spell = homebrew({ name: 'Bola de hielo', baseItemId: 'fireball', baseKind: 'spell' });
    await open({ items: [spell] });
    const view = await section();
    expect(view.getByText(/^Evocación de nivel 3\. Se lanza como Bola de fuego/)).toBeTruthy();
    expect(view.getByText(/en esta mesa cuenta como un conjuro normal\.$/)).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Dejar como normal Bola de hielo de Kaela' }));
    await view.findByText('Bola de hielo es un conjuro normal en esta mesa.');
    expect(view.getByText(/La has dejado como un conjuro normal\./)).toBeTruthy();
  });

  test('a refusal says why and changes nothing', async () => {
    const { decisions } = await open();
    const view = await section();
    decisions.fail('network');
    fireEvent.click(view.getByRole('button', { name: /^Aceptar/ }));
    expect((await view.findByRole('alert')).textContent).toBe(NETWORK_MESSAGE);
    expect(view.getByRole('button', { name: /^Aceptar/ }).hasAttribute('disabled')).toBe(false);
    expect(view.getByText(/Hasta que decidas/)).toBeTruthy();
  });

  test('what was decided before shows how it stands', async () => {
    await open({ rulings: [{ ...accepted, characterId: 'other', verdict: 'plain' }, accepted] });
    expect((await section()).getByText(/La has aceptado/)).toBeTruthy();
    cleanup();
    await open({ rulings: [{ ...accepted, verdict: 'plain' }] });
    expect((await section()).getByText(/La has dejado como un objeto normal/)).toBeTruthy();
  });

  test('what was made for this campaign is asked for, though it fits', async () => {
    await open({
      items: (campaignId) => [
        homebrew({ origin: { kind: 'campaign', campaignId, campaignName: 'La mina' } }),
      ],
    });
    expect((await section()).getByText(/^Se ha creado para esta campaña\./)).toBeTruthy();
  });

  test('a sheet that cannot be read is named', async () => {
    await open({ unreadable: true });
    expect((await section()).getByText(/No he podido leer la ficha de Kaela/)).toBeTruthy();
  });

  test('appears when the character is seated', async () => {
    await open({ seated: false });
    expect(screen.queryByRole('region', { name: TITLE })).toBeNull();
    fireEvent.input(await screen.findByRole('combobox', { name: /Añadir personaje/ }), {
      target: { value: 'Kaela' },
    });
    fireEvent.click(await screen.findByRole('option', { name: /Kaela/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Añadir a la plaza/ }));
    expect(await section()).toBeTruthy();
  });

  test('a list that does not load can be asked for again', async () => {
    const { decisions } = await open({ failing: true });
    const alert = await screen.findByText('No he podido abrir las creaciones de los personajes.');
    decisions.fail(null);
    fireEvent.click(
      within(alert.closest('[role=alert]') as HTMLElement).getByRole('button', {
        name: 'Reintentar con las creaciones',
      }),
    );
    expect(await section()).toBeTruthy();
  });
});

describe('nothing to review', () => {
  test('when everything fits', async () => {
    await open({ items: [homebrew()] });
    await noSection();
  });

  test('when nobody brings anything made up', async () => {
    await open({ items: null });
    await noSection();
  });

  test('when the AI runs the table', async () => {
    await open({ gmMode: 'ia' });
    await noSection();
  });

  test('for who plays', async () => {
    await open({ as: PLAYER });
    await noSection();
  });
});
