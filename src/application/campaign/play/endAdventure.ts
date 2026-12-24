import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../../auth/messages';
import type { ProfileSource } from '../../character/wizard/ProfileSource';
import type { CompendiumRepository } from '../../compendium/CompendiumRepository';
import type { SessionGateway } from '../../table/SessionGateway';
import type { Ending, EndingError, EndingGateway, EndingOutcome } from './EndingGateway';

/** More than any level asks for. */
export const MAX_ENDING_XP = 400_000;

export type EndingProposal = {
  readonly party: readonly string[];
  readonly beaten: number;
  /** What each one gets for the creatures beaten, shared out among the party. */
  readonly forCreatures: number;
  /** What each one gets for finishing: as much as for an encounter of their level. */
  readonly forFinishing: number;
};

const sum = (numbers: readonly number[]): number => numbers.reduce((all, one) => all + one, 0);

/** The experience to suggest for each character: what the creatures are worth, shared out, and a prize for getting to the end. */
export function proposedEnding(
  { party, beaten }: Pick<Ending, 'party' | 'beaten'>,
  xpOf: ReadonlyMap<string, number>,
  { encounterXpBudget }: Pick<RuleProfile, 'encounterXpBudget'>,
): EndingProposal {
  const level = Math.round(sum(party.map((member) => member.level)) / party.length);
  return {
    party: party.map(({ name }) => name),
    beaten: beaten.length,
    forCreatures: Math.floor(sum(beaten.map((id) => xpOf.get(id) ?? 0)) / party.length),
    forFinishing: encounterXpBudget.at(level - 1)?.moderate ?? 0,
  };
}

const MESSAGES: Record<EndingError, string> = {
  forbidden: 'Solo quien dirige la partida puede terminar la aventura.',
  not_ready: 'Terminar la aventura aún no está disponible en este servidor.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

const ALREADY_ENDED =
  'Esta aventura ya está terminada. Al empezar otra sesión se abre de nuevo, para seguir con otra.';
const COMBAT_RUNNING = 'Hay un combate en marcha: termínalo antes de terminar la aventura.';
const NOBODY = 'No hay ningún personaje en la mesa.';

type Deps = {
  readonly ending: EndingGateway;
  readonly sessions: Pick<SessionGateway, 'summarise'>;
  readonly compendium: Pick<CompendiumRepository, 'monster'>;
  readonly profiles: ProfileSource;
};

type Told<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; message: string };

const told = (message: string) => ({ ok: false, message }) as const;

/** What to suggest to whoever ends the adventure, or why it cannot end now, in plain words. */
export async function proposeEnding(
  { ending, compendium, profiles }: Omit<Deps, 'sessions'>,
  campaignId: string,
): Promise<Told<EndingProposal>> {
  const read = await ending.read(campaignId);
  if (!read.ok) return told(MESSAGES[read.error]);
  if (read.value.ended) return told(ALREADY_ENDED);
  if (read.value.party.length === 0) return told(NOBODY);
  try {
    const profile = await profiles.load();
    const monsters = await Promise.all(
      [...new Set(read.value.beaten)].map((id) => compendium.monster(id)),
    );
    const xpOf = new Map(
      monsters.flatMap((monster) => (monster ? [[monster.id, monster.challenge.xp] as const] : [])),
    );
    return { ok: true, value: proposedEnding(read.value, xpOf, profile) };
  } catch {
    return told(NETWORK_MESSAGE);
  }
}

const REFUSED: Record<Exclude<EndingOutcome['kind'], 'done'>, string> = {
  already_ended: ALREADY_ENDED,
  combat_running: COMBAT_RUNNING,
};

/** Ends the adventure and has the summary of its last session written; says why it did not end, or null. */
export async function endAdventure(
  { ending, sessions }: Pick<Deps, 'ending' | 'sessions'>,
  campaignId: string,
  xp: number,
): Promise<string | null> {
  const done = await ending.end(campaignId, xp);
  if (!done.ok) return MESSAGES[done.error];
  if (done.value.kind !== 'done') return REFUSED[done.value.kind];
  if (done.value.session !== null) void sessions.summarise(campaignId, done.value.session, false);
  return null;
}
