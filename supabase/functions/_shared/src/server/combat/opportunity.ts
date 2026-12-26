// Generated from src/server/combat/opportunity.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { LoadedBoard, MoveAttack, WalkReactions, WalkReply } from '../board/ports.ts';
import type { ActContext, Plan } from './actContext.ts';
import { GM_SEAT } from './aiCombat.ts';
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
import { clearLine } from './reach.ts';
import { mayReactTo, reactionAttack } from './reactors.ts';
import { isUp } from './standing.ts';
import type { State } from './turnFlow.ts';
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

/** The walk and the combat it happens in, as they stand before the first attack. */
type Scene = {
  board: LoadedBoard;
  combat: StoredCombat;
  policy: CombatPolicy;
  ownerId: string;
  walker: BoardToken;
  disengaged: boolean;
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

/** What the attacks of a walk have done so far, which is what the next one is worked out against. */
function createCourse({ board, combat, walker: first }: Scene) {
  let walker = first;
  /** The temporary hit points the walker has left, once an attack has told; before, the sheet says. */
  let temporary: number | undefined;
  const reacted = new Map<string, CombatantRow>();
  const tokens = new Map<string, TokenChange>();
  const sheets = new Map<string, SheetChange>();
  const spent: SpentChange[] = [];
  const events: CombatEvent[] = [];

  const rowOf = ({ token, row }: Reactor) => reacted.get(token.id) ?? row;

  return {
    walker: () => walker,
    events: () => events.length,
    rowOf,
    /** The combat with the walker about to leave `cell`. */
    stateAt: ({ x, y }: Cell): State => ({
      combat,
      board: { ...board, tokens: withWalker(board.tokens, { ...walker, x, y }) },
    }),
    /** The fighters as the sheets have them, but for what the walker has lost or spent on the way. */
    fightersFrom: (known: Fighters): Fighters => ({
      of: async (table, asked) => {
        const found = await known.of(table, asked);
        if (temporary === undefined) return found;
        const mine = found.get(walker.id) as Fighter;
        const { use } = sheets.get(walker.characterId as string) as SheetChange;
        return new Map([
          ...found,
          [
            walker.id,
            { ...mine, temporaryHitPoints: temporary, endures: !use && mine.endures === true },
          ],
        ]);
      },
    }),
    add(reactor: Reactor, plan: Plan<unknown>) {
      for (const change of plan.tokens) {
        const before = tokens.get(change.id);
        const blows = [before, change].flatMap((one) => one?.blows ?? []);
        tokens.set(change.id, { ...before, ...change, blows });
        walker = changed(walker, change);
      }
      for (const sheet of plan.sheets) {
        sheets.set(sheet.characterId, { ...sheets.get(sheet.characterId), ...sheet });
        temporary = sheet.temporary;
      }
      reacted.set(reactor.token.id, { ...rowOf(reactor), reactionUsed: true });
      spent.push(...plan.spent);
      events.push(...plan.events);
    },
    written: (): Omit<MoveAttack, 'requestKey'> => ({
      tokens: [...tokens.values()],
      sheets: [...sheets.values()],
      spent,
      events,
      fell: !isUp(walker),
    }),
  };
}
type Course = ReturnType<typeof createCourse>;

const withWalker = (tokens: readonly BoardToken[], walker: BoardToken): BoardToken[] =>
  tokens.map((token) => (token.id === walker.id ? walker : token));

/** Whether a step of the walker, from `before` to `after`, provokes the attack of `reactor`. */
function provokes(
  { board: { map }, policy, walker, disengaged }: Scene,
  course: Course,
  reactor: Reactor,
  before: Cell,
  after: Cell,
): boolean {
  const { token, fighter, attack } = reactor;
  const row = course.rowOf(reactor);
  const stands = ({ x, y }: Cell) => ({ x, y, size: walker.size });
  return policy.provokes(
    {
      feetBefore: distanceFeet(map, token, stands(before)),
      feetAfter: distanceFeet(map, token, stands(after)),
      disengaged,
      walking: true,
    },
    {
      reachFeet: attack.reachFeet,
      allowance: policy.allowance(
        { speedFeet: token.speedFeet, attacksPerAction: fighter.attacksPerAction },
        { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
      ),
      reactionUsed: row.reactionUsed,
      holding: row.holdReaction,
      seesMover:
        clearLine(map, token, stands(before)) &&
        !token.conditions.includes('blinded') &&
        !course.walker().conditions.includes('invisible') &&
        (allegianceOf(token.side) === 'foe' || isShownToPlayers(walker)),
    },
  );
}

const sourceOf = ({ source, id }: FighterAttack) =>
  source === 'entry' ? { entry: id } : { weaponId: id };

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

  async function sceneOf(board: LoadedBoard, walker: BoardToken): Promise<Scene | null> {
    const combat = await combats.current(board.campaignId);
    if (!combat) return null;
    const { ownerId } = (await combats.campaignOf(board.campaignId)) as CombatCampaign;
    const row = combat.combatants.find(({ tokenId }) => tokenId === walker.id) as CombatantRow;
    return {
      board,
      combat,
      policy: combatFor(board.profileId) as CombatPolicy,
      ownerId,
      walker,
      disengaged: row.disengaged,
    };
  }

  async function reactorsTo({ walker, board, combat }: Scene): Promise<Reactor[]> {
    const hostile = combat.combatants.flatMap((row) => {
      const other = board.tokens.find(({ id }) => id === row.tokenId);
      return other && mayReactTo(walker, other) ? [{ token: other, row }] : [];
    });
    if (hostile.length === 0) return [];
    const known = await fighters.of(board, [walker, ...hostile.map(({ token }) => token)]);
    return hostile
      .flatMap(({ token, row }) => {
        const fighter = known.get(token.id) as Fighter;
        const attack = reactionAttack(fighter);
        return attack ? [{ token, row, fighter, attack }] : [];
      })
      .sort(inOrder);
  }

  /** The attack of `reactor` on the walker as it leaves `cell`, its dice and its lines named from `key`. */
  function attackOf(scene: Scene, course: Course, reactor: Reactor, cell: Cell, key: string) {
    const nextId = idsFromKey(sha256, key);
    const context: ActContext = {
      role: GM_SEAT.role,
      actor: { kind: 'person', userId: scene.ownerId },
      state: course.stateAt(cell),
      member: { token: reactor.token, row: course.rowOf(reactor) },
      policy: scene.policy,
      fighters: course.fightersFrom(fighters),
      nextId,
      roll: async (request) =>
        roller({
          ...request,
          campaignId: scene.board.campaignId,
          rollerId: scene.ownerId,
          requestKey: await nextId(),
        }),
    };
    return planAttack(context, {
      targetId: scene.walker.id,
      source: sourceOf(reactor.attack),
      economy: 'reaction',
    });
  }

  return {
    async along({ board, token, cells, key }): Promise<WalkReply> {
      const scene = await sceneOf(board, token);
      if (!scene) return { ok: true, walk: null };
      const { combat } = scene;
      const reactors = await reactorsTo(scene);
      const base = `opportunity:${key ?? `${combat.id}:${combat.round}:${board.version}:${token.id}`}`;
      const course = createCourse(scene);

      /** The steps walked: all of them, or those before the one it falls on; null when an attack cannot be worked out. */
      const walk = async (): Promise<number | null> => {
        let before: Cell = token;
        for (const [step, after] of cells.entries()) {
          for (const reactor of reactors) {
            if (!provokes(scene, course, reactor, before, after)) continue;
            const planned = await attackOf(
              scene,
              course,
              reactor,
              before,
              `${base}:${course.events()}`,
            );
            if (!planned.ok) return null;
            course.add(reactor, planned.plan);
            if (!isUp(course.walker())) return step;
          }
          before = after;
        }
        return cells.length;
      };

      const steps = await walk();
      if (steps === null) return { ok: false };
      if (course.events() === 0) return { ok: true, walk: null };
      return {
        ok: true,
        walk: {
          steps,
          tokens: withWalker(board.tokens, course.walker()),
          attack: {
            requestKey: await uuidFromKey(sha256, `${base}:key`, 0),
            ...course.written(),
          },
        },
      };
    },
  };
}
