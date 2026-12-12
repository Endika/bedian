import { describe, expect, test } from 'vitest';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';

export type CampaignFactory = () => { as(userId: string): CampaignAccess };

const ANA = 'ana';
const BEN = 'ben';

const ok = <T>(value: T) => ({ ok: true, value });
const fail = (error: string) => ({ ok: false, error });

/**
 * What every `CampaignAccess` must do. It runs against the in-memory fake; to run it against a
 * local Supabase (`supabase start`), build a factory that signs in one client per user id with the
 * adapter from `createSupabaseApis` and pass it here.
 */
export function describeCampaignAccess(name: string, makeStore: CampaignFactory): void {
  describe(`${name} as campaign access`, () => {
    test('the sandbox is a table called Mesa de pruebas with the chosen profile', async () => {
      const sandbox = await makeStore().as(ANA).ensureSandbox('srd-5.2');
      expect(
        sandbox.ok && { title: sandbox.value.title, profileId: sandbox.value.profileId },
      ).toStrictEqual({ title: 'Mesa de pruebas', profileId: 'srd-5.2' });
      expect(sandbox.ok && sandbox.value.kind).toBe('sandbox');
    });

    test('asking again returns the very same sandbox, whatever the profile', async () => {
      const ana = makeStore().as(ANA);
      const first = await ana.ensureSandbox('srd-5.2');
      expect(await ana.ensureSandbox('srd-5.2')).toStrictEqual(first);
      expect(await ana.ensureSandbox('other')).toStrictEqual(first);
    });

    test('two calls at the same time give one sandbox', async () => {
      const ana = makeStore().as(ANA);
      const [one, two] = await Promise.all([
        ana.ensureSandbox('srd-5.2'),
        ana.ensureSandbox('srd-5.2'),
      ]);
      expect(one).toStrictEqual(two);
      const exported = await ana.exportAll();
      expect(exported.ok && exported.value.length).toBe(1);
    });

    test('each person has their own sandbox', async () => {
      const store = makeStore();
      const ana = await store.as(ANA).ensureSandbox('srd-5.2');
      const ben = await store.as(BEN).ensureSandbox('srd-5.2');
      expect(ana.ok && ben.ok && ana.value.id !== ben.value.id).toBe(true);
    });

    test('a profile id that is not valid is refused', async () => {
      expect(await makeStore().as(ANA).ensureSandbox('SRD 5.2')).toStrictEqual(fail('invalid'));
      expect(await makeStore().as(ANA).ensureSandbox('')).toStrictEqual(fail('invalid'));
    });

    test('the export has the sandbox with the person as its only member, a gm that owns it', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      expect(sandbox.ok).toBe(true);
      const created = sandbox.ok ? sandbox.value : null;
      expect(await ana.exportAll()).toStrictEqual(
        ok([{ ...created, role: 'gm', memberCount: 1, ownedByYou: true }]),
      );
    });

    test('physical dice are off on a new table, and the gm turns them on and off', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      expect(await ana.getSettings(id)).toStrictEqual(ok({ allowPhysicalDice: false }));
      expect(await ana.setPhysicalDice(id, true)).toStrictEqual(ok({ allowPhysicalDice: true }));
      expect(await ana.getSettings(id)).toStrictEqual(ok({ allowPhysicalDice: true }));
      expect(await ana.setPhysicalDice(id, true)).toStrictEqual(ok({ allowPhysicalDice: true }));
      expect(await ana.setPhysicalDice(id, false)).toStrictEqual(ok({ allowPhysicalDice: false }));
      expect(await ana.getSettings(id)).toStrictEqual(ok({ allowPhysicalDice: false }));
    });

    test('someone who is not at the table can neither read nor change its settings', async () => {
      const store = makeStore();
      const sandbox = await store.as(ANA).ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      await store.as(ANA).setPhysicalDice(id, true);
      expect(await store.as(BEN).getSettings(id)).toStrictEqual(fail('forbidden'));
      expect(await store.as(BEN).setPhysicalDice(id, false)).toStrictEqual(fail('forbidden'));
      expect(await store.as(ANA).getSettings(id)).toStrictEqual(ok({ allowPhysicalDice: true }));
    });

    test('a table that does not exist has no settings for anyone', async () => {
      const ana = makeStore().as(ANA);
      const missing = '99999999-9999-4999-8999-999999999999';
      expect(await ana.getSettings(missing)).toStrictEqual(fail('forbidden'));
      expect(await ana.setPhysicalDice(missing, true)).toStrictEqual(fail('forbidden'));
    });

    test('a person with no campaigns exports an empty list', async () => {
      expect(await makeStore().as(ANA).exportAll()).toStrictEqual(ok([]));
    });

    test('the export never includes the campaigns of someone else', async () => {
      const store = makeStore();
      await store.as(BEN).ensureSandbox('srd-5.2');
      expect(await store.as(ANA).exportAll()).toStrictEqual(ok([]));
    });
  });
}
