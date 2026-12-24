import { describe, expect, test } from 'vitest';
import { ONE_NIGHT, ORDINARY_DAY } from '../../../src/application/rest/RestGateway';
import { createSupabaseBoard } from '../../../src/infrastructure/supabase/supabaseBoard';
import { createSupabaseCombat } from '../../../src/infrastructure/supabase/supabaseCombat';
import { createSupabaseRest } from '../../../src/infrastructure/supabase/supabaseRest';
import {
  parseBorderBody,
  parseDisguiseBody,
  parseNoticeDcBody,
  parsePatchBody,
  parsePlaceBody,
  parseRemoveCopiesBody,
  parseRouteBody,
  parseTransferBody,
} from '../../../src/server/board/boardBody';
import { parseActBody } from '../../../src/server/combat/actBody';
import { parseApplyBody, parsePreviewBody, parseViewBody } from '../../../src/server/rest/restBody';

const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The bodies as they reach the server, whatever it answers. */
function wire() {
  const sent: unknown[] = [];
  const functions = {
    async invoke(_name: string, { body }: { body: object }) {
      sent.push(JSON.parse(JSON.stringify(body)));
      return { data: null, error: null };
    },
  };
  return { sent, api: { functions } };
}

describe('the server reads what the app sends', () => {
  test('to rest, with everybody and with some', async () => {
    const { sent, api } = wire();
    const rest = createSupabaseRest(api);
    const request = {
      campaignId: id(1),
      requestKey: id(2),
      day: 1,
      ...ONE_NIGHT,
      interrupted: false,
      conditions: ORDINARY_DAY,
      confirmDeaths: false,
    };
    await rest.preview(id(1), null, ORDINARY_DAY, ONE_NIGHT);
    await rest.preview(id(1), [id(3)], ORDINARY_DAY, { kind: 'short', days: 1 });
    expect(sent.splice(0).map(parsePreviewBody)).toMatchObject([
      { characterIds: null },
      { characterIds: [id(3)] },
    ]);
    await rest.apply({ ...request, characterIds: null });
    await rest.apply({ ...request, characterIds: [id(3)] });
    expect(sent.splice(0).map(parseApplyBody)).toMatchObject([
      { characterIds: null },
      { characterIds: [id(3)] },
    ]);
    await rest.day(id(1));
    await rest.hitDice(id(1), id(3));
    expect(sent.map(parseViewBody)).toMatchObject([{ characterId: null }, { characterId: id(3) }]);
  });

  test('to change a token or a board with nothing where something could be', async () => {
    const { sent, api } = wire();
    const board = createSupabaseBoard(api as never);
    const token = { boardId: id(1), tokenId: id(2), version: 1 };
    const asked: [Promise<unknown>, (body: unknown) => unknown][] = [
      [board.setRoute({ ...token, route: null }), parseRouteBody],
      [board.setBorder({ ...token, color: null }), parseBorderBody],
      [board.setNoticeDc({ ...token, dc: null }), parseNoticeDcBody],
      [board.patch({ ...token, ownerId: null }), parsePatchBody],
      [board.patch({ ...token, hp: null }), parsePatchBody],
      [
        board.disguise({ ...token, label: 'Vecina', side: 'neutral', portrait: null }),
        (body) => parseDisguiseBody(body, new Set()),
      ],
      [board.removeCopies({ boardId: id(1), version: 1 }), parseRemoveCopiesBody],
      [board.transfer(id(1), 1), parseTransferBody],
      [
        board.place({
          boardId: id(1),
          version: 1,
          token: {
            label: 'Lobo',
            side: 'foe',
            category: 'medium',
            ambientScript: null,
            monsterId: null,
            x: 0,
            y: 0,
            speedFeet: 30,
            hidden: false,
            noticeDc: null,
            ownerId: null,
          },
        }),
        (body) => parsePlaceBody(body, new Set()),
      ],
    ];
    await Promise.all(asked.map(([request]) => request));
    expect(asked.map(([, read], index) => read(sent[index]))).not.toContain(null);
  });

  test('to ask for a saving throw that only leaves a condition', async () => {
    const { sent, api } = wire();
    await createSupabaseCombat(api).act({
      campaignId: id(1),
      requestKey: id(2),
      tokenId: id(3),
      act: {
        kind: 'save',
        targetIds: [id(4)],
        source: {
          custom: {
            abilityId: 'dex',
            dc: 12,
            damage: null,
            damageTypeId: null,
            halfOnSuccess: false,
            conditionId: 'prone',
          },
        },
      },
    });
    expect(parseActBody(sent[0])).not.toBeNull();
  });
});
