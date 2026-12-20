// Generated from src/server/combat/opportunity.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { MoveAttack, WalkReactions, WalkReply } from '../board/ports.ts';
import type { ActContext } from './actContext.ts';
import { planAttack } from './attackPlan.ts';
import type { CombatRoller } from './combatRoller.ts';
import type {
  CombatantRow,
  CombatCampaign,
  CombatEvent,
  CombatStore,
  Fighter,
  FighterAttack,
  Fighters,
  SheetChange,
  SpentChange,
  StoredCombat,
  TokenChange,
} from './ports.ts';
import { clearLine, distanceFeet } from './reach.ts';
import { mayReactTo, reactionAttack } from './reactors.ts';
import { isUp } from './standing.ts';
import { idsFromKey, uuidFromKey } from './uuidFromKey.ts';

export type OpportunityDeps = {
  combats: CombatStore;
  fighters: Fighters;
  roller: CombatRoller;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
  sha256: Sha256;
};

type Reactor = { token: BoardToken; row: CombatantRow; fighter: Fighter; attack: FighterAttack };

/** What the attacks of a walk have done so far, which is what the next one is worked out against. */
type Course = {
  walker: BoardToken;
  /** The temporary hit points the walker has left, once an attack has told; before, the sheet says. */
  temporary: number | undefined;
  /** The reactions that are spent. */
  rows: Map<string, CombatantRow>;
  tokens: Map<string, TokenChange>;
  sheets: Map<string, SheetChange>;
  spent: SpentChange[];
  events: CombatEvent[];
};

/** The token as it is after what the database will write of it; an attack always says the hit points it leaves. */
const changed = (token: BoardToken, change: TokenChange): BoardToken => ({
  ...token,
  hpCurrent: change.hpCurrent as number,
  conditions: change.conditions ?? token.conditions,
  deathSaves: {
    successes: change.deathSuccesses ?? token.deathSaves.successes,
    failures: change.deathFailures ?? token.deathSaves.failures,
    stable: change.stable ?? token.deathSaves.stable,
  },
});

const inOrder = (a: Reactor, b: Reactor): number =>
  a.row.position - b.row.position || a.token.id.localeCompare(b.token.id);

/**
 * What a walk provokes. The creatures of the combat that are hostile to the one that walks and have a melee attack are
 * asked, in the order of the initiative, at each step of the path, with the footprints of both and the walker standing
 * on the cell it leaves; each one that the rules say reacts makes the first melee attack it has, with the rules and the
 * lines of an attack of the combat, and the next step meets what the attack did. A walker that falls goes no further.
 * Nothing is written here. The dice are rolled with keys that come from the move, or from `key`, the one of the step
 * of the AI that asks for it, so asking again meets the same rolls and the same lines.
 */
export function createWalkReactions(deps: OpportunityDeps): WalkReactions {
  const { combats, fighters, roller, combatFor, sha256 } = deps;

  async function reactorsTo(
    walker: BoardToken,
    board: Parameters<WalkReactions['along']>[0]['board'],
    combat: StoredCombat,
  ): Promise<Reactor[]> {
    const hostile = combat.combatants.flatMap((row) => {
      const other = board.tokens.find(({ id }) => id === row.tokenId);
      return other && mayReactTo(walker, other) ? [{ token: other, row }] : [];
    });
    if (hostile.length === 0) return [];
    const known = await fighters.of(board.profileId, [
      walker,
      ...hostile.map(({ token }) => token),
    ]);
    return hostile
      .flatMap(({ token, row }) => {
        const fighter = known.get(token.id) as Fighter;
        const attack = reactionAttack(fighter);
        return attack ? [{ token, row, fighter, attack }] : [];
      })
      .sort(inOrder);
  }

  return {
    async along({ board, token, cells, key }): Promise<WalkReply> {
      const combat = await combats.current(board.campaignId);
      if (!combat) return { ok: true, walk: null };
      const campaign = (await combats.campaignOf(board.campaignId)) as CombatCampaign;
      const policy = combatFor(board.profileId) as CombatPolicy;
      const disengaged = (combat.combatants.find((row) => row.tokenId === token.id) as CombatantRow)
        .disengaged;
      const reactors = await reactorsTo(token, board, combat);
      const base = `opportunity:${key ?? `${combat.id}:${combat.round}:${board.version}:${token.id}`}`;
      const course: Course = {
        walker: token,
        temporary: undefined,
        rows: new Map(),
        tokens: new Map(),
        sheets: new Map(),
        spent: [],
        events: [],
      };
      const stands = (cell: Cell) => ({ x: cell.x, y: cell.y, size: token.size });
      const positions: Cell[] = [{ x: token.x, y: token.y }, ...cells];
      let walked = cells.length;

      steps: for (let step = 0; step < cells.length; step += 1) {
        const before = positions[step] as Cell;
        const after = positions[step + 1] as Cell;
        for (const reactor of reactors) {
          const row = course.rows.get(reactor.token.id) ?? reactor.row;
          const provoked = policy.provokes(
            {
              feetBefore: distanceFeet(board.map, reactor.token, stands(before)),
              feetAfter: distanceFeet(board.map, reactor.token, stands(after)),
              disengaged,
              walking: true,
            },
            {
              reachFeet: reactor.attack.reachFeet,
              allowance: policy.allowance(
                {
                  speedFeet: reactor.token.speedFeet,
                  attacksPerAction: reactor.fighter.attacksPerAction,
                },
                {
                  conditions: reactor.token.conditions,
                  exhaustion: reactor.token.exhaustion,
                  dodging: row.dodging,
                },
              ),
              reactionUsed: row.reactionUsed,
              holding: row.holdReaction,
              seesMover:
                clearLine(board.map, reactor.token, stands(before)) &&
                !reactor.token.conditions.includes('blinded') &&
                !course.walker.conditions.includes('invisible') &&
                (allegianceOf(reactor.token.side) === 'foe' || isShownToPlayers(token)),
            },
          );
          if (!provoked) continue;

          const ids = idsFromKey(sha256, `${base}:${course.events.length}`);
          const context: ActContext = {
            role: 'gm',
            actor: { kind: 'person', userId: campaign.ownerId },
            state: {
              combat: {
                ...combat,
                combatants: combat.combatants.map((one) => course.rows.get(one.tokenId) ?? one),
              },
              board: {
                ...board,
                tokens: board.tokens.map((other) =>
                  other.id === token.id ? { ...course.walker, x: before.x, y: before.y } : other,
                ),
              },
            },
            member: { token: reactor.token, row },
            policy,
            fighters: {
              of: async (profileId, tokens) => {
                const found = await fighters.of(profileId, tokens);
                const mine = found.get(token.id);
                return course.temporary === undefined || !mine
                  ? found
                  : new Map([
                      ...found,
                      [token.id, { ...mine, temporaryHitPoints: course.temporary }],
                    ]);
              },
            },
            nextId: ids,
            roll: async ({ spec, purpose, visibility }) =>
              roller({
                campaignId: board.campaignId,
                rollerId: campaign.ownerId,
                requestKey: await ids(),
                spec,
                purpose,
                visibility,
              }),
          };
          const planned = await planAttack(context, {
            kind: 'attack',
            targetId: token.id,
            source:
              reactor.attack.source === 'entry'
                ? { entry: reactor.attack.id }
                : { weaponId: reactor.attack.id },
            economy: 'reaction',
          });
          if (!planned.ok) return { ok: false };
          const { plan } = planned;
          for (const change of plan.tokens) {
            course.tokens.set(change.id, { ...course.tokens.get(change.id), ...change });
            course.walker = changed(course.walker, change);
          }
          for (const sheet of plan.sheets) {
            course.sheets.set(sheet.characterId, {
              ...course.sheets.get(sheet.characterId),
              ...sheet,
            });
            course.temporary = sheet.temporary;
          }
          course.rows.set(reactor.token.id, { ...row, reactionUsed: true });
          course.spent.push(...plan.spent);
          course.events.push(...plan.events);
          if (!isUp(course.walker)) {
            walked = step;
            break steps;
          }
        }
      }
      if (course.events.length === 0) return { ok: true, walk: null };
      const attack: MoveAttack = {
        requestKey: await uuidFromKey(sha256, `${base}:key`, 0),
        tokens: [...course.tokens.values()],
        sheets: [...course.sheets.values()],
        spent: course.spent,
        events: course.events,
        fell: !isUp(course.walker),
      };
      return {
        ok: true,
        walk: {
          steps: walked,
          tokens: board.tokens.map((other) => (other.id === token.id ? course.walker : other)),
          attack,
        },
      };
    },
  };
}
