import type {
  AbilityId,
  MonsterAttack,
  MonsterDamage,
  MonsterSave,
} from '../../../domain/rules/RuleProfile.ts';
import type { Glossary } from './glossary.ts';

const ATTACK_HEAD =
  /^Tirada de ataque (cuerpo a cuerpo o a distancia|cuerpo a cuerpo|a distancia): \+(\d+)(?: a acertar| \([^)]*\))?, alcance (.+?)\. Acierto: /u;
const SAVE_HEAD = /^Tirada de salvación de (\p{L}+): CD (\d+)/u;
const FAILURE = /(?:Primer fallo|Fallo): /u;
const HALF_ON_SUCCESS = /Éxito: (?:solo )?la mitad del daño/u;
const DISTANCE = /^(\d+(?:,\d+)?)(?:\/(\d+(?:,\d+)?))? m$/u;
const NUMBERS: Readonly<Record<string, number>> = {
  un: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
};
/** "un ataque", "tres ataques", "y uno con", "dos veces": a number that counts attacks. */
const ATTACKS_NAMED = /\b(un|uno|dos|tres|cuatro|cinco|seis)(?= ataques?\b| con | veces\b)/gu;
const ALTERNATIVE = / o (?:realiza|hace|emplea|utiliza) /u;

const ALSO = ' más ';

const metres = (text: string): number => Number(text.replace(',', '.'));

/** "1d8 + 2" is "1d8+2" and "1d6 − 1" is "1d6-1"; a fixed amount keeps its figure. */
const diceOf = (shown: string | undefined, amount: string): string =>
  shown === undefined ? amount : shown.replaceAll(/\s/gu, '').replace('−', '-');

function damageClause(glossary: Glossary): RegExp {
  const names = Object.values(glossary.damageTypes)
    .map(({ name }) => name.toLowerCase())
    .join('|');
  return new RegExp(
    `^(\\d+)(?: \\(([^)]+)\\))? de daño (?:de )?(${names})(?![\\p{L}])(?! si )`,
    'u',
  );
}

/**
 * The damage a text states from its start: "7 (1d8 + 3) de daño cortante más 2 (1d4) de daño de
 * fuego". It stops at the first thing that is not a plain amount of damage, so an extra amount
 * that depends on a condition ("… si la tirada de ataque tenía ventaja") is not part of it.
 */
export function damageFrom(text: string, glossary: Glossary): MonsterDamage[] {
  const clause = damageClause(glossary);
  const idOf = new Map(
    Object.entries(glossary.damageTypes).map(([id, { name }]) => [name.toLowerCase(), id]),
  );
  const damage: MonsterDamage[] = [];
  let rest = text;
  for (let found = clause.exec(rest); found !== null; found = clause.exec(rest)) {
    const [whole, amount, shown, name] = found as unknown as [
      string,
      string,
      string | undefined,
      string,
    ];
    damage.push({ dice: diceOf(shown, amount), damageTypeId: idOf.get(name) as string });
    rest = rest.slice(whole.length);
    if (!rest.startsWith(ALSO)) {
      break;
    }
    rest = rest.slice(ALSO.length);
  }
  return damage;
}

function rangeOf(kind: string, reach: string): Omit<MonsterAttack, 'bonus' | 'damage'> | null {
  const none = { reachMetres: null, normalMetres: null, longMetres: null };
  if (kind === 'cuerpo a cuerpo') {
    const melee = DISTANCE.exec(reach);
    return melee === null || melee[2] !== undefined
      ? null
      : { ...none, range: 'melee', reachMetres: metres(melee[1] as string) };
  }
  if (kind === 'a distancia') {
    const ranged = DISTANCE.exec(reach);
    return ranged === null
      ? null
      : {
          ...none,
          range: 'ranged',
          normalMetres: metres(ranged[1] as string),
          longMetres: ranged[2] === undefined ? null : metres(ranged[2]),
        };
  }
  const [near, far, ...rest] = reach.split(' o ');
  const melee = DISTANCE.exec(near as string);
  const ranged = DISTANCE.exec(String(far).replace(/ a distancia$/u, ''));
  return rest.length > 0 || melee === null || melee[2] !== undefined || ranged === null
    ? null
    : {
        range: 'both',
        reachMetres: metres(melee[1] as string),
        normalMetres: metres(ranged[1] as string),
        longMetres: ranged[2] === undefined ? null : metres(ranged[2]),
      };
}

/**
 * The attack an action describes ("Tirada de ataque cuerpo a cuerpo: +4, …"); null if it is none
 * or its distances are unreadable. A hit that does no damage ("tendrá el estado de agarrado") has
 * an empty `damage`.
 */
export function attackFrom(description: string, glossary: Glossary): MonsterAttack | null {
  const head = ATTACK_HEAD.exec(description);
  if (head === null) {
    return null;
  }
  const range = rangeOf(head[1] as string, head[3] as string);
  const damage = damageFrom(description.slice(head[0].length), glossary);
  return range === null ? null : { ...range, bonus: Number(head[2]), damage };
}

/** The saving throw an entry asks for ("Tirada de salvación de Destreza: CD 13, …"); null if it asks for none. */
export function saveFrom(description: string, glossary: Glossary): MonsterSave | null {
  const head = SAVE_HEAD.exec(description);
  if (head === null) {
    return null;
  }
  const abilityId = Object.entries(glossary.abilities).find(
    ([, { name }]) => name === head[1],
  )?.[0];
  if (abilityId === undefined) {
    return null;
  }
  const failure = FAILURE.exec(description);
  return {
    abilityId: abilityId as AbilityId,
    dc: Number(head[2]),
    damage:
      failure === null
        ? []
        : damageFrom(description.slice(failure.index + failure[0].length), glossary),
    halfOnSuccess: HALF_ON_SUCCESS.test(description),
  };
}

/**
 * The attacks of the Multiattack action that its first sentence names: "un ataque de mordisco y
 * dos con sus garras" is 3. Of two ways to attack ("… o realiza dos ataques …") the larger counts.
 * It is 1 when there is no Multiattack or the sentence names no number.
 */
export function attacksPerActionFrom(description: string | undefined): number {
  const sentence = (description ?? '').split('. ')[0] as string;
  const counts = sentence
    .split(ALTERNATIVE)
    .map((way) =>
      Array.from(
        way.matchAll(ATTACKS_NAMED),
        ([, word]) => NUMBERS[word as string] as number,
      ).reduce((total, count) => total + count, 0),
    );
  return Math.max(1, ...counts);
}
