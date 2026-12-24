import { describe, expect, test } from 'vitest';
import { CAMPAIGN_LIMIT } from '../../../src/application/campaign/CampaignAccess';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { describeCampaignAccess } from './CampaignAccess.contract';

describeCampaignAccess('the in-memory fake', () => createFakeCampaignStore());

describe('the limit per person', () => {
  test('is 20', () => {
    expect(CAMPAIGN_LIMIT).toBe(20);
  });

  test('the 20th campaign is allowed and the 21st is refused', async () => {
    const store = createFakeCampaignStore();
    for (let n = 1; n < CAMPAIGN_LIMIT; n++) store.seedCampaign('ana', `c${n}`);
    const ana = store.as('ana');
    expect(await ana.ensureSandbox('srd-5.2')).toHaveProperty('ok', true);
    const exported = await ana.exportAll();
    expect(exported.ok && exported.value.length).toBe(CAMPAIGN_LIMIT);
  });

  test('a person with 20 campaigns and no sandbox cannot get one', async () => {
    const store = createFakeCampaignStore();
    for (let n = 1; n <= CAMPAIGN_LIMIT; n++) store.seedCampaign('ana', `c${n}`);
    expect(await store.as('ana').ensureSandbox('srd-5.2')).toStrictEqual({
      ok: false,
      error: 'too_many',
    });
    expect(await store.as('ben').ensureSandbox('srd-5.2')).toHaveProperty('ok', true);
  });

  test('asking for an existing sandbox at the limit still works', async () => {
    const store = createFakeCampaignStore({ limit: 2 });
    const ana = store.as('ana');
    const first = await ana.ensureSandbox('srd-5.2');
    store.seedCampaign('ana', 'second');
    expect(await ana.ensureSandbox('srd-5.2')).toStrictEqual(first);
  });

  test('the limit comes before the check of the profile id', async () => {
    const store = createFakeCampaignStore({ limit: 1 });
    store.seedCampaign('ana', 'only');
    expect(await store.as('ana').ensureSandbox('BAD PROFILE')).toStrictEqual({
      ok: false,
      error: 'too_many',
    });
  });
});

describe('creating at the limit', () => {
  test('the sandbox counts towards the limit of campaigns', async () => {
    const store = createFakeCampaignStore({ limit: 2 });
    const ana = store.as('ana');
    await ana.ensureSandbox('srd-5.2');
    expect(await ana.create('Una')).toHaveProperty('ok', true);
    expect(await ana.create('Dos')).toStrictEqual({ ok: false, error: 'too_many' });
  });
});

describe('the check of the profile id', () => {
  test('accepts the ids of the format and refuses the rest', async () => {
    for (const id of ['srd-5.2', 'a', '0', 'a'.repeat(64), 'a.b-c']) {
      expect(await createFakeCampaignStore().as('ana').ensureSandbox(id)).toHaveProperty(
        'ok',
        true,
      );
    }
    for (const id of ['', 'SRD', 'srd 5', '-srd', '.srd', 'a'.repeat(65), 'srd_5', 'srd\n']) {
      expect(await createFakeCampaignStore().as('ana').ensureSandbox(id)).toStrictEqual({
        ok: false,
        error: 'invalid',
      });
    }
  });
});

describe('membership', () => {
  test('a player sees the campaign with their role, the member count and no ids of others', async () => {
    const store = createFakeCampaignStore();
    const id = store.seedCampaign('ana', 'Lost Mine');
    store.addPlayer(id, 'ben');
    const exported = await store.as('ben').exportAll();
    expect(exported).toStrictEqual({
      ok: true,
      value: [
        {
          id,
          title: 'Lost Mine',
          profileId: 'srd-5.2',
          kind: 'campaign',
          createdAt: '2026-12-13T10:00:00.000Z',
          ...DEFAULT_TABLE_SETTINGS,
          role: 'player',
          memberCount: 2,
          ownedByYou: false,
        },
      ],
    });
  });

  test('the owner is the gm and owns the campaign', async () => {
    const store = createFakeCampaignStore();
    store.seedCampaign('ana', 'Lost Mine');
    const exported = await store.as('ana').exportAll();
    expect(
      exported.ok &&
        exported.value.map(({ role, ownedByYou, memberCount }) => [role, ownedByYou, memberCount]),
    ).toStrictEqual([['gm', true, 1]]);
  });

  test('someone who is not a member sees nothing', async () => {
    const store = createFakeCampaignStore();
    store.seedCampaign('ana', 'Lost Mine');
    expect(await store.as('ben').exportAll()).toStrictEqual({ ok: true, value: [] });
  });

  test('the limit counts the campaigns a person owns, not those where they play', async () => {
    const store = createFakeCampaignStore({ limit: 1 });
    store.addPlayer(store.seedCampaign('ben', 'one'), 'ana');
    store.addPlayer(store.seedCampaign('ben', 'two'), 'ana');
    expect(await store.as('ana').ensureSandbox('srd-5.2')).toHaveProperty('ok', true);
    expect(await store.as('ana').ensureSandbox('srd-5.2')).toHaveProperty('ok', true);
  });

  test('the campaigns come in order of creation', async () => {
    const store = createFakeCampaignStore();
    store.seedCampaign('ana', 'first');
    await store.as('ana').ensureSandbox('srd-5.2');
    store.seedCampaign('ana', 'third');
    const exported = await store.as('ana').exportAll();
    expect(exported.ok && exported.value.map(({ title }) => title)).toStrictEqual([
      'first',
      'Mesa de pruebas',
      'third',
    ]);
    expect(exported.ok && exported.value.map(({ createdAt }) => createdAt)).toStrictEqual([
      '2026-12-13T10:00:00.000Z',
      '2026-12-13T10:00:01.000Z',
      '2026-12-13T10:00:02.000Z',
    ]);
  });
});

describe('physical dice', () => {
  test('a player reads the option but cannot change it, and the gm can', async () => {
    const store = createFakeCampaignStore();
    const id = store.seedCampaign('ana', 'Lost Mine');
    store.addPlayer(id, 'ben');
    expect(await store.as('ben').getSettings(id)).toStrictEqual({
      ok: true,
      value: { ...DEFAULT_TABLE_SETTINGS, allowPhysicalDice: false, role: 'player', gmId: 'ana' },
    });
    expect(await store.as('ben').setPhysicalDice(id, true)).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
    expect(await store.as('ana').setPhysicalDice(id, true)).toStrictEqual({
      ok: true,
      value: { ...DEFAULT_TABLE_SETTINGS, allowPhysicalDice: true, role: 'gm', gmId: 'ana' },
    });
    expect(await store.as('ben').getSettings(id)).toStrictEqual({
      ok: true,
      value: { ...DEFAULT_TABLE_SETTINGS, allowPhysicalDice: true, role: 'player', gmId: 'ana' },
    });
  });

  test('the option is per campaign and does not show in the campaign itself', async () => {
    const store = createFakeCampaignStore();
    const one = store.seedCampaign('ana', 'one');
    const two = store.seedCampaign('ana', 'two');
    await store.as('ana').setPhysicalDice(one, true);
    expect(await store.as('ana').getSettings(two)).toStrictEqual({
      ok: true,
      value: { ...DEFAULT_TABLE_SETTINGS, allowPhysicalDice: false, role: 'gm', gmId: 'ana' },
    });
    const exported = await store.as('ana').exportAll();
    expect(exported.ok && Object.keys(exported.value[0] ?? {})).not.toContain('allowPhysicalDice');
  });
});

describe('a failing store', () => {
  test('answers every call with the error', async () => {
    const ana = createFakeCampaignStore({ failWith: 'network' }).as('ana');
    const failed = { ok: false, error: 'network' };
    expect(await ana.create('Mesa')).toStrictEqual(failed);
    expect(await ana.listMine()).toStrictEqual(failed);
    expect(await ana.ensureSandbox('srd-5.2')).toStrictEqual(failed);
    expect(await ana.getSettings('x')).toStrictEqual(failed);
    expect(await ana.setPhysicalDice('x', true)).toStrictEqual(failed);
    expect(await ana.setTableSettings('x', DEFAULT_TABLE_SETTINGS)).toStrictEqual(failed);
    expect(await ana.deleteCampaign('x')).toStrictEqual(failed);
    expect(await ana.leaveCampaign('x')).toStrictEqual(failed);
    expect(await ana.exportAll()).toStrictEqual(failed);
  });
});

test('the store records the calls', async () => {
  const store = createFakeCampaignStore();
  await store.as('ana').create('Mesa');
  await store.as('ana').listMine();
  await store.as('ana').ensureSandbox('srd-5.2');
  await store.as('ana').exportAll();
  await store.as('ana').getSettings('x');
  await store.as('ana').setPhysicalDice('x', true);
  await store.as('ana').setTableSettings('x', DEFAULT_TABLE_SETTINGS);
  await store.as('ana').deleteCampaign('x');
  await store.as('ana').leaveCampaign('x');
  expect(store.calls).toStrictEqual([
    'create:ana',
    'listMine:ana',
    'ensureSandbox:ana',
    'exportAll:ana',
    'getSettings:ana',
    'setPhysicalDice:ana',
    'setTableSettings:ana',
    'deleteCampaign:ana',
    'leaveCampaign:ana',
  ]);
});
