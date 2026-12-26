import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  assetErrorMessage,
  compressErrorMessage,
} from '../../../../src/application/assets/messages';
import { CUT_FAILED_MESSAGE } from '../../../../src/application/assets/savePortrait';
import { characterErrorMessage } from '../../../../src/application/character/messages';
import {
  PORTRAIT_REMOVED,
  PORTRAIT_SAVED,
  PortraitSection,
} from '../../../../src/ui/pages/characters/sheet/PortraitSection';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { createFakeAssetGatewayStore } from '../../../fakes/fakeAssetGateway';
import { createFakeCharacterStore } from '../../../fakes/fakeCharacters';
import { createFakeUploads } from '../../../fakes/fakeUploads';
import { renderApp } from '../../renderApp';
import { FIGHTER_ID, fighter, signedIn, USER } from './sheetHarness';

const ASSET = 'b0000000-0000-4000-8000-000000000042';

let failLoads = false;

class FakeImage {
  naturalWidth = 800;
  naturalHeight = 400;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => (failLoads ? this.onerror?.() : this.onload?.()));
  }
}

const revoked: string[] = [];

beforeEach(() => {
  failLoads = false;
  revoked.length = 0;
  vi.stubGlobal('Image', FakeImage);
  URL.createObjectURL = () => 'blob:picked';
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
});

afterEach(async () => {
  cleanup();
  await new Promise((done) => setTimeout(done, 0));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const header = (side: number) => {
  const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...be32(13),
    0x49,
    0x48,
    0x44,
    0x52,
    ...be32(side),
    ...be32(side),
    8,
    6,
    0,
    0,
    0,
  ]);
};
const photo = () => new File([header(400)], 'yo.png', { type: 'image/png' });

async function open(seeded = false) {
  const files = createFakeAssetGatewayStore();
  if (seeded) files.store.seed({ id: ASSET, owner_id: 'ana', kind: 'portrait' });
  const uploads = createFakeUploads(files, 'ana');
  const store = createFakeCharacterStore();
  const repository = store.as(USER);
  await repository.create(fighter(), 'srd-5.2');
  if (seeded) await repository.setPortrait(FIGHTER_ID, ASSET);
  const rendered = renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
    auth: await signedIn(),
    characters: repository,
    assets: files.as('ana'),
    uploads,
  });
  await screen.findByRole('heading', { level: 1, name: fighter().name });
  return { ...rendered, repository, files, uploads };
}

const chooser = () => screen.getByLabelText('Elegir una foto para el retrato') as HTMLInputElement;
const pick = (file: File) => fireEvent.change(chooser(), { target: { files: [file] } });
const slider = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

describe('the portrait on the sheet', () => {
  test('offers to put one when the character has none, with the stock portrait of its kind in its place', async () => {
    await open();
    expect(await screen.findByRole('button', { name: 'Poner un retrato' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quitar el retrato' })).toBeNull();
    const face = screen.getByRole('img', { name: /^Retrato de/ }) as HTMLImageElement;
    expect(face.getAttribute('src')).toBe('/bedian/portraits/humano-f-combatiente.webp');
  });

  test('shows the initial in its place when its species has no stock portrait', async () => {
    const repository = createFakeCharacterStore().as(USER);
    render(
      <ServicesProvider services={{ assets: createFakeAssetGatewayStore().as('ana') } as never}>
        <PortraitSection
          repository={repository}
          characterId={FIGHTER_ID}
          name="Aldara"
          defaultPortrait={null}
          onShown={() => undefined}
        />
      </ServicesProvider>,
    );
    await screen.findByRole('button', { name: 'Poner un retrato' });
    expect(screen.queryByRole('img', { name: /^Retrato de/ })).toBeNull();
    expect(screen.getByText('A')).toBeTruthy();
  });

  test('does not offer the picker until it knows whether there is a portrait', async () => {
    const files = createFakeAssetGatewayStore();
    const repository = createFakeCharacterStore().as(USER);
    await repository.create(fighter(), 'srd-5.2');
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
      auth: await signedIn(),
      characters: repository,
      assets: files.as('ana'),
    });
    const button = (await screen.findByRole('button', {
      name: 'Poner un retrato',
    })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  test('shows the one it has, and offers to change it or take it away', async () => {
    const { repository } = await open(true);
    await screen.findByRole('button', { name: 'Cambiar el retrato' });
    expect(await repository.portrait(FIGHTER_ID)).toStrictEqual({ ok: true, value: ASSET });
  });

  test('shows the picture of the portrait it has, described by the name of the character', async () => {
    await open(true);
    await waitFor(() =>
      expect(
        (screen.getByRole('img', { name: `Retrato de ${fighter().name}` }) as HTMLImageElement).src,
      ).toContain(ASSET),
    );
  });

  test('picking a photo opens the editor with a round preview and three sliders in their start position', async () => {
    await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(photo());
    const form = await screen.findByRole('form', { name: 'Recortar el retrato' });
    expect(form).toBeTruthy();
    expect(slider('Acercar').value).toBe('1');
    expect(slider('Acercar').max).toBe('8');
    expect(slider('Mover a los lados').value).toBe('50');
    expect(slider('Mover arriba y abajo').value).toBe('50');
    const preview = screen.getByRole('img', { name: 'Así se verá el retrato en la ficha' });
    expect(preview.style.backgroundSize).toBe('320px 160px');
    expect(preview.style.backgroundPosition).toBe('-80px 0px');
  });

  test('the sliders move what the preview shows', async () => {
    await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(photo());
    await screen.findByRole('form', { name: 'Recortar el retrato' });
    fireEvent.input(slider('Acercar'), { target: { value: '2' } });
    fireEvent.input(slider('Mover a los lados'), { target: { value: '0' } });
    fireEvent.input(slider('Mover arriba y abajo'), { target: { value: '100' } });
    const preview = screen.getByRole('img', { name: 'Así se verá el retrato en la ficha' });
    expect(preview.style.backgroundSize).toBe('640px 320px');
    expect(preview.style.backgroundPosition).toBe('0px -160px');
  });

  test('saving cuts the crop, sends it as a portrait, gives it to the character and shows it', async () => {
    const { repository, files, uploads } = await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(photo());
    await screen.findByRole('form', { name: 'Recortar el retrato' });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar el retrato' }));
    await screen.findByText(PORTRAIT_SAVED);
    expect(uploads.cuts).toStrictEqual([{ sourceX: 200, sourceY: 0, sourceSide: 400, size: 256 }]);
    const [row] = files.store.rows;
    expect(row?.kind).toBe('portrait');
    expect(await repository.portrait(FIGHTER_ID)).toStrictEqual({ ok: true, value: row?.id });
    expect(screen.queryByRole('form', { name: 'Recortar el retrato' })).toBeNull();
    expect(await screen.findByRole('img', { name: `Retrato de ${fighter().name}` })).toBeTruthy();
    await waitFor(() => expect(revoked).toStrictEqual(['blob:picked']));
  });

  test('cancelling the editor changes nothing and frees the picture', async () => {
    const { repository } = await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(photo());
    await screen.findByRole('form', { name: 'Recortar el retrato' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Recortar el retrato' })).toBeNull(),
    );
    expect(revoked).toStrictEqual(['blob:picked']);
    expect(await repository.portrait(FIGHTER_ID)).toStrictEqual({ ok: true, value: null });
  });

  test('says in words when the photo cannot be cut, and keeps the editor open', async () => {
    const { uploads } = await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(photo());
    await screen.findByRole('form', { name: 'Recortar el retrato' });
    uploads.failNextCut();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar el retrato' }));
    expect((await screen.findByRole('alert')).textContent).toBe(CUT_FAILED_MESSAGE);
    expect(screen.getByRole('form', { name: 'Recortar el retrato' })).toBeTruthy();
  });

  test('refuses a file that is no photo before opening the editor', async () => {
    await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(new File([new Uint8Array([1, 2, 3, 4])], 'x.bin'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      compressErrorMessage('unsupported_type'),
    );
    expect(screen.queryByRole('form', { name: 'Recortar el retrato' })).toBeNull();
  });

  test('says so when the browser cannot open the photo', async () => {
    failLoads = true;
    await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(photo());
    expect((await screen.findByRole('alert')).textContent).toBe(compressErrorMessage('unreadable'));
    expect(revoked).toStrictEqual(['blob:picked']);
  });

  test('ignores a choice of no file', async () => {
    await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    fireEvent.change(chooser(), { target: { files: [] } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('form', { name: 'Recortar el retrato' })).toBeNull();
  });

  test('taking the portrait away leaves the character with none, and says so', async () => {
    const { repository } = await open(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar el retrato' }));
    await screen.findByText(PORTRAIT_REMOVED);
    expect(await repository.portrait(FIGHTER_ID)).toStrictEqual({ ok: true, value: null });
    expect(screen.getByRole('img', { name: /^Retrato de/ }).getAttribute('src')).toBe(
      '/bedian/portraits/humano-f-combatiente.webp',
    );
    expect(screen.getByRole('button', { name: 'Poner un retrato' })).toBeTruthy();
  });

  test('says what went wrong when taking it away fails, and keeps the portrait', async () => {
    const files = createFakeAssetGatewayStore();
    files.store.seed({ id: ASSET, owner_id: 'ana', kind: 'portrait' });
    const repository = createFakeCharacterStore().as(USER);
    await repository.create(fighter(), 'srd-5.2');
    await repository.setPortrait(FIGHTER_ID, ASSET);
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
      auth: await signedIn(),
      characters: { ...repository, setPortrait: async () => ({ ok: false, error: 'network' }) },
      assets: files.as('ana'),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar el retrato' }));
    expect((await screen.findByRole('alert')).textContent).toBe(characterErrorMessage('network'));
    expect(screen.getByRole('img', { name: /^Retrato de/ })).toBeTruthy();
  });

  test('says what went wrong when the file of the portrait cannot be opened', async () => {
    const files = createFakeAssetGatewayStore();
    const repository = createFakeCharacterStore().as(USER);
    await repository.create(fighter(), 'srd-5.2');
    await repository.setPortrait(FIGHTER_ID, ASSET);
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
      auth: await signedIn(),
      characters: repository,
      assets: files.as('ana'),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(assetErrorMessage('not_found'));
    expect(screen.getByRole('button', { name: 'Poner un retrato' })).toBeTruthy();
  });

  test('the button opens the file chooser', async () => {
    await open();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(await screen.findByRole('button', { name: 'Poner un retrato' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(click.mock.contexts[0]).toBe(chooser());
  });

  test('sending the editor again while the first is being answered saves once', async () => {
    const { files } = await open();
    await screen.findByRole('button', { name: 'Poner un retrato' });
    pick(photo());
    const form = await screen.findByRole('form', { name: 'Recortar el retrato' });
    fireEvent.submit(form);
    fireEvent.submit(form);
    await screen.findByText(PORTRAIT_SAVED);
    expect(files.store.rows).toHaveLength(1);
  });

  test('says what went wrong when the portrait cannot be read', async () => {
    const files = createFakeAssetGatewayStore();
    const repository = createFakeCharacterStore().as(USER);
    await repository.create(fighter(), 'srd-5.2');
    renderApp(`/bedian/personajes/${FIGHTER_ID}`, {
      auth: await signedIn(),
      characters: { ...repository, portrait: async () => ({ ok: false, error: 'network' }) },
      assets: files.as('ana'),
    });
    expect((await screen.findByRole('alert')).textContent).toBe(characterErrorMessage('network'));
  });
});
