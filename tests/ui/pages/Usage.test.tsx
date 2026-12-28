import { cleanup, screen, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { AI_MONTH_SPENT_MESSAGE } from '../../../src/application/account/usage';
import type { GmGateway } from '../../../src/application/ai/GmGateway';
import type { AssetGateway, OwnAsset } from '../../../src/application/assets/AssetGateway';
import { NETWORK_MESSAGE } from '../../../src/application/auth/messages';
import { blankMap } from '../../../src/application/board/editor/blankMap';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeGm } from '../../fakes/fakeGm';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const FAILED = { ok: false, error: 'network' } as const;

async function open(
  allowance: Awaited<ReturnType<GmGateway['allowance']>>,
  files: Awaited<ReturnType<AssetGateway['exportMine']>>,
  mapsFail = false,
) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeMapStore().as('ana');
  await store.create({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Plaza',
    map: blankMap(5, 5),
  });
  renderApp('/bedian/cuenta', {
    auth,
    maps: mapsFail ? { ...store, outline: async () => FAILED } : store,
    gm: { ...createFakeGm(), allowance: async () => allowance },
    assets: { exportMine: async () => files } as AssetGateway,
  });
  return within(await screen.findByRole('region', { name: 'Tu consumo' }));
}

const SPENT = { spentPercent: 35, renewsAt: '2026-12-29T00:00:00.000Z', monthSpent: false };
const FILES = [{ bytes: 25_000_000 }] as OwnAsset[];
const bar = (name: string) => ({ name });

test('shows the pictures, the maps and what is spent of the AI, each with its bar', async () => {
  const usage = await open({ ok: true, value: SPENT }, { ok: true, value: FILES });
  const images = await usage.findByRole<HTMLProgressElement>('progressbar', bar('Imágenes'));
  expect(images.position).toBe(0.25);
  expect(usage.getByText('25 MB de 100 MB · 1 de 300 imágenes')).toBeTruthy();
  const maps = await usage.findByRole<HTMLProgressElement>('progressbar', bar('Mapas'));
  expect(maps.position).toBe(0.01);
  expect(usage.getByText('1 de 100')).toBeTruthy();
  const ai = await usage.findByRole<HTMLProgressElement>('progressbar', bar('Máster con IA, hoy'));
  expect(ai.position).toBe(0.35);
  expect(usage.getByText(/^Has gastado un 35 %/)).toBeTruthy();
});

test('says that the month is spent whatever the day of the person', async () => {
  const value = { ...SPENT, monthSpent: true };
  const usage = await open({ ok: true, value }, { ok: true, value: [] });
  expect(await usage.findByText(AI_MONTH_SPENT_MESSAGE)).toBeTruthy();
  const ai = usage.getByRole<HTMLProgressElement>('progressbar', bar('Máster con IA, hoy'));
  expect(ai.position).toBe(1);
});

test('tells what cannot be read, with no bar of its own', async () => {
  const usage = await open(FAILED, FAILED, true);
  expect(await usage.findAllByText(NETWORK_MESSAGE)).toHaveLength(3);
  expect(usage.queryByRole('progressbar')).toBeNull();
});

test('does not mention the AI where there is none', async () => {
  const usage = await open({ ok: false, error: 'not_configured' }, { ok: true, value: FILES });
  expect(await usage.findByRole('progressbar', bar('Mapas'))).toBeTruthy();
  expect(usage.queryByText('Máster con IA, hoy')).toBeNull();
});
