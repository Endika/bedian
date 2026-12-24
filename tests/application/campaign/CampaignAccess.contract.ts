import { describe, expect, test } from 'vitest';
import type {
  CampaignAccess,
  CampaignRole,
} from '../../../src/application/campaign/CampaignAccess';
import {
  DEFAULT_TABLE_SETTINGS,
  MAX_LIMIT_LENGTH,
  MAX_LIMITS,
  type TableSettings,
} from '../../../src/domain/campaign/tableSettings';

export type CampaignFactory = () => {
  as(userId: string): CampaignAccess;
  /** A campaign owned by `ownerId` with `userId` as one of its players. */
  withPlayer(ownerId: string, userId: string): string;
};

const ANA = 'ana';
const BEN = 'ben';

const ok = <T>(value: T) => ({ ok: true, value });
const settingsOf = (allowPhysicalDice: boolean, role: CampaignRole = 'gm') => ({
  ...DEFAULT_TABLE_SETTINGS,
  allowPhysicalDice,
  role,
  gmId: ANA,
});
const CHOSEN: TableSettings = {
  playMode: 'heroe',
  gmMode: 'humano',
  lines: ['sangre', 'duelo'],
  veils: ['miedo'],
  romance: true,
  distanceUnit: 'ft',
  replyLength: 'detallado',
  barColors: ['#111111', '#222222', '#333333'],
};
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
        ok([
          { ...created, ...DEFAULT_TABLE_SETTINGS, role: 'gm', memberCount: 1, ownedByYou: true },
        ]),
      );
    });

    test('physical dice are off on a new table, and the gm turns them on and off', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      expect(await ana.getSettings(id)).toStrictEqual(ok(settingsOf(false)));
      expect(await ana.setPhysicalDice(id, true)).toStrictEqual(ok(settingsOf(true)));
      expect(await ana.getSettings(id)).toStrictEqual(ok(settingsOf(true)));
      expect(await ana.setPhysicalDice(id, true)).toStrictEqual(ok(settingsOf(true)));
      expect(await ana.setPhysicalDice(id, false)).toStrictEqual(ok(settingsOf(false)));
      expect(await ana.getSettings(id)).toStrictEqual(ok(settingsOf(false)));
    });

    test('someone who is not at the table can neither read nor change its settings', async () => {
      const store = makeStore();
      const sandbox = await store.as(ANA).ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      await store.as(ANA).setPhysicalDice(id, true);
      expect(await store.as(BEN).getSettings(id)).toStrictEqual(fail('forbidden'));
      expect(await store.as(BEN).setPhysicalDice(id, false)).toStrictEqual(fail('forbidden'));
      expect(await store.as(ANA).getSettings(id)).toStrictEqual(ok(settingsOf(true)));
    });

    test('a table that does not exist has no settings for anyone', async () => {
      const ana = makeStore().as(ANA);
      const missing = '99999999-9999-4999-8999-999999999999';
      expect(await ana.getSettings(missing)).toStrictEqual(fail('forbidden'));
      expect(await ana.setPhysicalDice(missing, true)).toStrictEqual(fail('forbidden'));
    });

    test('a new table has the default settings and the person is its gm', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      expect(await ana.getSettings(sandbox.ok ? sandbox.value.id : '')).toStrictEqual(
        ok(settingsOf(false)),
      );
    });

    test('a player reads the settings with their own role', async () => {
      const store = makeStore();
      const id = store.withPlayer(ANA, BEN);
      expect(await store.as(BEN).getSettings(id)).toStrictEqual(ok(settingsOf(false, 'player')));
    });

    test('the gm sets the table settings, everyone reads them and the export carries them', async () => {
      const store = makeStore();
      const id = store.withPlayer(ANA, BEN);
      expect(await store.as(ANA).setTableSettings(id, CHOSEN)).toStrictEqual(
        ok({ ...CHOSEN, allowPhysicalDice: false, role: 'gm', gmId: ANA }),
      );
      expect(await store.as(BEN).getSettings(id)).toStrictEqual(
        ok({ ...CHOSEN, allowPhysicalDice: false, role: 'player', gmId: ANA }),
      );
      const exported = await store.as(BEN).exportAll();
      expect(exported.ok && exported.value[0]).toMatchObject(CHOSEN);
    });

    test('setting the table keeps the physical dice and the other way round', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      await ana.setPhysicalDice(id, true);
      expect(await ana.setTableSettings(id, CHOSEN)).toStrictEqual(
        ok({ ...CHOSEN, allowPhysicalDice: true, role: 'gm', gmId: ANA }),
      );
      expect(await ana.setPhysicalDice(id, false)).toStrictEqual(
        ok({ ...CHOSEN, allowPhysicalDice: false, role: 'gm', gmId: ANA }),
      );
    });

    test('the lists are trimmed, without empty items or repeats, and keep their order', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      const saved = await ana.setTableSettings(id, {
        ...CHOSEN,
        lines: ['  b ', 'a', '', '   ', 'b'],
        veils: ['x', ' x'],
      });
      expect(saved.ok && [saved.value.lines, saved.value.veils]).toStrictEqual([['b', 'a'], ['x']]);
      expect(await ana.getSettings(id)).toStrictEqual(saved);
    });

    test('10 items of 120 characters are saved; 11 items or 121 characters are invalid', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      const items = (n: number, length = 5) =>
        Array.from({ length: n }, (_, i) => String(i).padEnd(length, 'x'));
      expect(
        (
          await ana.setTableSettings(id, {
            ...CHOSEN,
            lines: items(MAX_LIMITS, MAX_LIMIT_LENGTH),
            veils: items(MAX_LIMITS),
          })
        ).ok,
      ).toBe(true);
      expect(
        await ana.setTableSettings(id, { ...CHOSEN, lines: items(MAX_LIMITS + 1) }),
      ).toStrictEqual(fail('invalid'));
      expect(
        await ana.setTableSettings(id, { ...CHOSEN, veils: items(MAX_LIMITS + 1) }),
      ).toStrictEqual(fail('invalid'));
      expect(
        await ana.setTableSettings(id, { ...CHOSEN, lines: ['a'.repeat(MAX_LIMIT_LENGTH + 1)] }),
      ).toStrictEqual(fail('invalid'));
      expect(
        await ana.setTableSettings(id, { ...CHOSEN, veils: ['a'.repeat(MAX_LIMIT_LENGTH + 1)] }),
      ).toStrictEqual(fail('invalid'));
    });

    test('an invalid change leaves the settings as they were', async () => {
      const ana = makeStore().as(ANA);
      const sandbox = await ana.ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      await ana.setTableSettings(id, CHOSEN);
      await ana.setTableSettings(id, { ...CHOSEN, romance: false, lines: ['a'.repeat(121)] });
      expect(await ana.getSettings(id)).toStrictEqual(
        ok({ ...CHOSEN, allowPhysicalDice: false, role: 'gm', gmId: ANA }),
      );
    });

    test('a player cannot change the table settings', async () => {
      const store = makeStore();
      const id = store.withPlayer(ANA, BEN);
      expect(await store.as(BEN).setTableSettings(id, CHOSEN)).toStrictEqual(fail('forbidden'));
      expect(await store.as(ANA).getSettings(id)).toStrictEqual(ok(settingsOf(false)));
    });

    test('someone who is not at the table, or a table that does not exist, is forbidden', async () => {
      const store = makeStore();
      const sandbox = await store.as(ANA).ensureSandbox('srd-5.2');
      const id = sandbox.ok ? sandbox.value.id : '';
      expect(await store.as(BEN).setTableSettings(id, CHOSEN)).toStrictEqual(fail('forbidden'));
      expect(
        await store.as(ANA).setTableSettings('99999999-9999-4999-8999-999999999999', CHOSEN),
      ).toStrictEqual(fail('forbidden'));
    });

    test('a person with no campaigns exports an empty list', async () => {
      expect(await makeStore().as(ANA).exportAll()).toStrictEqual(ok([]));
    });

    test('the export never includes the campaigns of someone else', async () => {
      const store = makeStore();
      await store.as(BEN).ensureSandbox('srd-5.2');
      expect(await store.as(ANA).exportAll()).toStrictEqual(ok([]));
    });

    test('a created campaign has the trimmed title, the SRD profile and its creator as gm', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create('  La mina perdida ');
      expect(
        created.ok && {
          title: created.value.title,
          profileId: created.value.profileId,
          kind: created.value.kind,
        },
      ).toStrictEqual({ title: 'La mina perdida', profileId: 'srd-5.2', kind: 'campaign' });
      const listed = await ana.listMine();
      expect(
        listed.ok && listed.value.map(({ title, role, memberCount }) => [title, role, memberCount]),
      ).toStrictEqual([['La mina perdida', 'gm', 1]]);
    });

    test('a title of 80 characters is created, an empty one or one of 81 is invalid', async () => {
      const ana = makeStore().as(ANA);
      expect(await ana.create('a'.repeat(80))).toHaveProperty('ok', true);
      expect(await ana.create('')).toStrictEqual(fail('invalid'));
      expect(await ana.create('   ')).toStrictEqual(fail('invalid'));
      expect(await ana.create('a'.repeat(81))).toStrictEqual(fail('invalid'));
      const listed = await ana.listMine();
      expect(listed.ok && listed.value.length).toBe(1);
    });

    test('the 21st campaign is refused and the 20th is not', async () => {
      const ana = makeStore().as(ANA);
      for (let n = 1; n <= 20; n++)
        expect(await ana.create(`Mesa ${n}`)).toHaveProperty('ok', true);
      expect(await ana.create('Una más')).toStrictEqual(fail('too_many'));
      expect(await makeStore().as(BEN).create('Mía')).toHaveProperty('ok', true);
    });

    test('the list has the sandbox first and then the newest campaign', async () => {
      const ana = makeStore().as(ANA);
      await ana.create('Primera');
      await ana.ensureSandbox('srd-5.2');
      await ana.create('Segunda');
      const listed = await ana.listMine();
      expect(listed.ok && listed.value.map(({ title, kind }) => [title, kind])).toStrictEqual([
        ['Mesa de pruebas', 'sandbox'],
        ['Segunda', 'campaign'],
        ['Primera', 'campaign'],
      ]);
    });

    test('the list has a campaign where the person only plays, with their role and the headcount', async () => {
      const store = makeStore();
      const id = store.withPlayer(BEN, ANA);
      const listed = await store.as(ANA).listMine();
      expect(listed.ok && listed.value).toStrictEqual([
        expect.objectContaining({ id, role: 'player', memberCount: 2, kind: 'campaign' }),
      ]);
      const owner = await store.as(BEN).listMine();
      expect(owner.ok && owner.value.map(({ role }) => role)).toStrictEqual(['gm']);
    });

    test('the list never has the campaigns of someone else', async () => {
      const store = makeStore();
      await store.as(BEN).create('De Ben');
      await store.as(BEN).ensureSandbox('srd-5.2');
      expect(await store.as(ANA).listMine()).toStrictEqual(ok([]));
    });

    test('the person who made a campaign deletes it for everyone', async () => {
      const store = makeStore();
      const id = store.withPlayer(ANA, BEN);
      expect(await store.as(ANA).deleteCampaign(id)).toStrictEqual(ok(null));
      expect(await store.as(ANA).listMine()).toStrictEqual(ok([]));
      expect(await store.as(BEN).listMine()).toStrictEqual(ok([]));
      expect(await store.as(BEN).getSettings(id)).toStrictEqual(fail('forbidden'));
    });

    test('a player and a stranger cannot delete a campaign, and it stays', async () => {
      const store = makeStore();
      const id = store.withPlayer(ANA, BEN);
      expect(await store.as(BEN).deleteCampaign(id)).toStrictEqual(fail('forbidden'));
      expect(await store.as('eli').deleteCampaign(id)).toStrictEqual(fail('forbidden'));
      const listed = await store.as(ANA).listMine();
      expect(listed.ok && listed.value.map((campaign) => campaign.id)).toStrictEqual([id]);
    });

    test('deleting a campaign that is not there is forbidden, the same as not being its owner', async () => {
      expect(await makeStore().as(ANA).deleteCampaign('nada')).toStrictEqual(fail('forbidden'));
    });

    test('a player leaves, and the campaign goes on for the rest', async () => {
      const store = makeStore();
      const id = store.withPlayer(ANA, BEN);
      expect(await store.as(BEN).leaveCampaign(id)).toStrictEqual(ok(null));
      expect(await store.as(BEN).listMine()).toStrictEqual(ok([]));
      expect(await store.as(BEN).getSettings(id)).toStrictEqual(fail('forbidden'));
      const owner = await store.as(ANA).listMine();
      expect(owner.ok && owner.value).toStrictEqual([
        expect.objectContaining({ id, role: 'gm', memberCount: 1 }),
      ]);
    });

    test('the one who made a campaign cannot leave it, nor a stranger, nor twice', async () => {
      const store = makeStore();
      const id = store.withPlayer(ANA, BEN);
      expect(await store.as(ANA).leaveCampaign(id)).toStrictEqual(fail('forbidden'));
      expect(await store.as('eli').leaveCampaign(id)).toStrictEqual(fail('forbidden'));
      await store.as(BEN).leaveCampaign(id);
      expect(await store.as(BEN).leaveCampaign(id)).toStrictEqual(fail('forbidden'));
      const owner = await store.as(ANA).listMine();
      expect(owner.ok && owner.value.map((campaign) => campaign.id)).toStrictEqual([id]);
    });

    test('a campaign carries the date it was created at', async () => {
      const ana = makeStore().as(ANA);
      const created = await ana.create('Con fecha');
      const listed = await ana.listMine();
      expect(created.ok && listed.ok && listed.value[0]?.createdAt).toBe(
        created.ok && created.value.createdAt,
      );
    });
  });
}
