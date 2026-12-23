import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AssetGateway } from '../../../../src/application/assets/AssetGateway';
import { compressErrorMessage } from '../../../../src/application/assets/messages';
import { CUT_FAILED_MESSAGE } from '../../../../src/application/assets/savePortrait';
import type { HomebrewItem } from '../../../../src/domain/character/Homebrew';
import { createContentIllustrations } from '../../../../src/infrastructure/assets/contentIllustrations';
import { HomebrewForm } from '../../../../src/ui/pages/characters/sheet/HomebrewForm';
import { HomebrewImage } from '../../../../src/ui/pages/characters/sheet/HomebrewImage';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { createFakeAssetGatewayStore } from '../../../fakes/fakeAssetGateway';
import { sharedProfile } from '../../../fakes/fakeProfiles';
import { createFakeUploads } from '../../../fakes/fakeUploads';

const illustrations = createContentIllustrations();

const profile = await sharedProfile();
const ASSET = 'b0000000-0000-4000-8000-000000000042';

/** The start of a PNG that says it is 400 by 400. */
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1,
  0x90, 0, 0, 1, 0x90, 8, 6, 0, 0, 0,
]);
const photo = () => new File([PNG], 'botas.png', { type: 'image/png' });

let size = { width: 800, height: 400 };
let failLoads = false;
const revoked: string[] = [];

class FakeImage {
  naturalWidth = size.width;
  naturalHeight = size.height;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => (failLoads ? this.onerror?.() : this.onload?.()));
  }
}

beforeEach(() => {
  size = { width: 800, height: 400 };
  failLoads = false;
  revoked.length = 0;
  vi.stubGlobal('Image', FakeImage);
  let made = 0;
  URL.createObjectURL = () => `blob:${++made}`;
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
});

afterEach(async () => {
  cleanup();
  await new Promise((done) => setTimeout(done, 0));
  vi.unstubAllGlobals();
});

function open() {
  const files = createFakeAssetGatewayStore();
  const uploads = createFakeUploads(files, 'ana');
  const onMake = vi.fn<(item: HomebrewItem) => void>();
  render(
    <ServicesProvider services={{ assets: files.as('ana'), uploads } as never}>
      <HomebrewForm
        profile={profile}
        level={1}
        madeBy="Ane"
        origin={{ kind: 'earlier' }}
        onMake={onMake}
        onCancel={() => {}}
      />
    </ServicesProvider>,
  );
  return { files, uploads, made: () => onMake.mock.calls[0]?.[0] };
}

const pick = (...picked: File[]) =>
  fireEvent.change(screen.getByLabelText('Elegir una imagen'), { target: { files: picked } });
const shown = () => screen.queryByRole('img', { name: 'La imagen que le has puesto' });

function make() {
  fireEvent.input(screen.getByLabelText('Nombre de la creación'), {
    target: { value: 'Botas del cobarde' },
  });
  fireEvent.input(screen.getByLabelText('Buscar el objeto del que parte'), {
    target: { value: 'Cimitarra' },
  });
  fireEvent.change(screen.getByLabelText('De qué objeto parte'), { target: { value: 'scimitar' } });
  const effect = screen.getByRole('option', { name: 'Mejor ataque y daño' }) as HTMLOptionElement;
  fireEvent.change(screen.getByLabelText('Añadir un efecto'), { target: { value: effect.value } });
  fireEvent.click(screen.getByRole('button', { name: 'Añadir este efecto' }));
  fireEvent.click(screen.getByRole('button', { name: 'Crear' }));
}

describe('a picture of its own', () => {
  test('is the centre square of the photo, and goes with the item', async () => {
    const { uploads, files, made } = open();
    const chooser = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Ponerle una imagen' }));
    expect(chooser).toHaveBeenCalledTimes(1);
    chooser.mockRestore();
    pick(photo());
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Crear' }) as HTMLButtonElement).disabled).toBe(
        true,
      ),
    );
    await screen.findByRole('button', { name: 'Cambiar la imagen' });
    expect(shown()?.getAttribute('src')).toBe('blob:1');
    expect(uploads.cuts).toStrictEqual([{ sourceX: 200, sourceY: 0, sourceSide: 400, size: 256 }]);
    expect(files.store.rows).toMatchObject([{ kind: 'portrait', status: 'ready' }]);
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Crear' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    expect(document.querySelector('.sheet-picture-field [role="status"]')?.textContent).toBe('');
    make();
    expect(made()?.imageAssetId).toBe(files.store.rows[0]?.id);
  });

  test('can be taken away, and then the item has none', async () => {
    const { made } = open();
    pick(photo());
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar la imagen' }));
    expect(shown()).toBeNull();
    await waitFor(() => expect(revoked).toStrictEqual(['blob:1']));
    make();
    expect(made()).toBeTruthy();
    expect(made()).not.toHaveProperty('imageAssetId');
  });

  test('is not touched when no photo is picked in the end', () => {
    const { files } = open();
    pick();
    expect(shown()).toBeNull();
    expect(files.store.rows).toStrictEqual([]);
  });

  test.each([
    [
      'a file that is no picture',
      () => {},
      () => new File(['hola'], 'a.txt'),
      compressErrorMessage('unsupported_type'),
      [],
    ],
    [
      'one the browser cannot read',
      () => {
        failLoads = true;
      },
      photo,
      compressErrorMessage('unreadable'),
      ['blob:1'],
    ],
    [
      'one that is empty',
      () => {
        size = { width: 0, height: 0 };
      },
      photo,
      compressErrorMessage('unreadable'),
      ['blob:1'],
    ],
  ])('says why it cannot be %s', async (_, prepare, file, message, freed) => {
    open();
    prepare();
    pick(file());
    expect((await screen.findByText(message)).getAttribute('role')).toBe('alert');
    expect(shown()).toBeNull();
    expect(revoked).toStrictEqual(freed);
    expect((screen.getByRole('button', { name: 'Crear' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  test('says when it could not be cut, and the next try starts clean', async () => {
    const { uploads } = open();
    uploads.failNextCut();
    pick(photo());
    await screen.findByText(CUT_FAILED_MESSAGE);
    expect(revoked).toStrictEqual(['blob:1']);
    pick(photo());
    await screen.findByRole('button', { name: 'Cambiar la imagen' });
    expect(screen.queryByText(CUT_FAILED_MESSAGE)).toBeNull();
  });
});

describe('where it is seen', () => {
  const picture = () => document.querySelector('img')?.getAttribute('src');
  const show = (assets: AssetGateway, imageAssetId: string | undefined) => (
    <ServicesProvider services={{ assets, illustrations } as never}>
      <HomebrewImage baseItemId="scimitar" casting={null} imageAssetId={imageAssetId} />
    </ServicesProvider>
  );

  test('it takes the place of that of the item it is made from, until it cannot be loaded', async () => {
    const files = createFakeAssetGatewayStore();
    files.store.seed({ id: ASSET, owner_id: 'ana', kind: 'portrait' });
    const assets = files.as('ana');
    const { rerender } = render(show(assets, ASSET));
    expect(picture()).toContain('scimitar');
    await waitFor(() => expect(picture()).toContain(ASSET));
    fireEvent.error(document.querySelector('img') as HTMLImageElement);
    await waitFor(() => expect(picture()).toContain('scimitar'));
    rerender(show(assets, undefined));
    expect(picture()).toContain('scimitar');
  });

  test('that of the item it is made from stays when there is none, or it may not be seen', async () => {
    const files = createFakeAssetGatewayStore();
    const asked: (readonly string[])[] = [];
    const assets: AssetGateway = {
      ...files.as('ana'),
      signUrls: async (ids) => {
        asked.push(ids);
        return { ok: false, error: 'network' };
      },
    };
    const { rerender } = render(show(assets, undefined));
    await new Promise((done) => setTimeout(done, 20));
    expect(asked).toStrictEqual([]);
    rerender(show(assets, ASSET));
    await waitFor(() => expect(asked).toStrictEqual([[ASSET]]));
    expect(picture()).toContain('scimitar');
  });

  test('an address that comes late does not take the place of another item', async () => {
    const answers: ((url: string) => void)[] = [];
    const assets = {
      signUrls: ([id]: readonly string[]) =>
        new Promise((resolve) =>
          answers.push((url) =>
            resolve({ ok: true, value: { urls: { [id as string]: url }, expiresAt: '' } }),
          ),
        ),
    } as unknown as AssetGateway;
    const { rerender } = render(show(assets, 'a'));
    await waitFor(() => expect(answers).toHaveLength(1));
    rerender(show(assets, 'b'));
    await waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.('https://x/b');
    await waitFor(() => expect(picture()).toBe('https://x/b'));
    answers[0]?.('https://x/a');
    await new Promise((done) => setTimeout(done, 20));
    expect(picture()).toBe('https://x/b');
  });

  test('a spell has that of the spell it is made from', () => {
    render(
      <ServicesProvider services={{ assets: {}, illustrations } as never}>
        <HomebrewImage
          baseItemId="fireball"
          casting="Evocación de nivel 3."
          imageAssetId={undefined}
        />
      </ServicesProvider>,
    );
    expect(picture()).toContain('/spells/');
  });
});
