// Generated from src/infrastructure/supabase/serverFighters.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { RAGING } from '../../domain/board/tokenConditions.ts';
import type { Character } from '../../domain/character/Character.ts';
import { RELENTLESS_ENDURANCE, type SpentFeatures } from '../../domain/character/ClassFeatures.ts';
import type { ExtraDamageStats } from '../../domain/character/DerivedStats.ts';
import { plusDamage } from '../../domain/dice/plainDamage.ts';
import type { Defences } from '../../domain/mechanics/CombatPolicy.ts';
import type { HomebrewTable } from '../../domain/mechanics/homebrewAtTable.ts';
import type { CharacterCombatStats } from '../../domain/mechanics/srd/combatStats.ts';
import type {
  Monster,
  MonsterAttack,
  MonsterDamageModifier,
  MonsterEntry,
  RuleProfile,
} from '../../domain/rules/RuleProfile.ts';
import { metersToFeet } from '../../domain/shared/units.ts';
import type {
  AttackDamage,
  Fighter,
  FighterAttack,
  FighterSave,
  Fighters,
  FightTable,
} from '../../server/combat/ports.ts';
import { SHEET_COLUMNS, type SheetRow, sheetCharacter } from './characterSheet.ts';
import type { RuleProfiles } from './ruleProfiles.ts';
import { homebrewTables, type ServerHomebrewApi } from './serverHomebrewTables.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const SPENT_COLUMNS = 'character_id, spent_features' as const;

type SpentRow = { character_id: string; spent_features: SpentFeatures };

/**
 * The slice of a service-role Supabase client that reads the sheets of the characters in a fight. It bypasses
 * row level security: only the combat function builds it.
 */
export type ServerFightersApi = ServerHomebrewApi & {
  from(table: 'characters'): {
    select(columns: typeof SHEET_COLUMNS): {
      in(
        column: 'id',
        values: readonly string[],
      ): { eq(column: 'profile_id', value: string): Reply<SheetRow[]> };
    };
  };
  from(table: 'character_wear'): {
    select(columns: typeof SPENT_COLUMNS): {
      in(column: 'character_id', values: readonly string[]): Reply<SpentRow[]>;
    };
  };
};

/** How a rule profile reads a character for a fight, or null for a profile this server does not know. */
export type CombatStatsOf = (
  profileId: string,
) =>
  | ((character: Character, profile: RuleProfile, table: HomebrewTable) => CharacterCombatStats)
  | null;

const feetOf = (metres: number | null): number | null =>
  metres === null ? null : metersToFeet(metres);

const typed = (modifiers: readonly MonsterDamageModifier[]): string[] =>
  modifiers.flatMap((modifier) => ('damageTypeId' in modifier ? [modifier.damageTypeId] : []));

const entryAttack = (name: string, attack: MonsterAttack): FighterAttack => ({
  source: 'entry',
  id: name,
  name,
  bonus: attack.bonus,
  reachFeet: feetOf(attack.reachMetres),
  normalFeet: feetOf(attack.normalMetres),
  longFeet: feetOf(attack.longMetres),
  damage: attack.damage,
});

const entrySave = ({ name, save }: MonsterEntry): FighterSave[] =>
  save === null
    ? []
    : [
        {
          id: name,
          name,
          abilityId: save.abilityId,
          dc: save.dc,
          damage: save.damage,
          halfOnSuccess: save.halfOnSuccess,
        },
      ];

/** What its stat block gives a creature of the bestiary: its armour class, its attacks and its defences. */
function creatureOf(monster: Monster): Fighter {
  const entries = [...monster.actions, ...monster.bonusActions, ...monster.reactions];
  const defences: Defences = {
    immunities: typed(monster.damageImmunities),
    resistances: typed(monster.damageResistances),
    vulnerabilities: typed(monster.damageVulnerabilities),
  };
  return {
    initiativeModifier: monster.initiative.modifier,
    attacksPerAction: monster.attacksPerAction,
    armorClass: monster.armorClass,
    defences,
    creatureTypeId: monster.type,
    attacks: entries.flatMap(({ name, attack }) =>
      attack === null ? [] : [entryAttack(name, attack)],
    ),
    saveBonuses: Object.fromEntries(
      monster.abilities.map(({ abilityId, save }) => [abilityId, save]),
    ),
    saves: entries.flatMap(entrySave),
  };
}

/** A creature the rules know nothing of rolls its d20 as it comes and makes one attack. */
const PLAIN: Fighter = { initiativeModifier: 0, attacksPerAction: 1 };

/** What is against something in words waits for the game master, who says when it counts. */
const extraDamage = ({ dice, damageTypeId, against }: ExtraDamageStats): AttackDamage[] => {
  if (against === null) return [{ dice, damageTypeId }];
  return against.kind === 'type' ? [{ dice, damageTypeId, against: against.creatureTypeId }] : [];
};

/** What a barbarian takes half of in its rage. */
const RAGE_RESISTANCES = ['bludgeoning', 'piercing', 'slashing'];

const characterOf = (
  character: Character,
  stats: CharacterCombatStats,
  spent: SpentFeatures,
  raging: boolean,
): Fighter => ({
  features: stats.features.map((feature) => ({
    ...feature,
    spent: feature.counter === null ? 0 : (spent[feature.counter.id] ?? 0),
  })),
  divineSpark: stats.divineSpark,
  sneakAttack: stats.sneakAttack,
  initiativeModifier: stats.initiativeModifier,
  attacksPerAction: stats.attacksPerAction,
  armorClass: stats.armorClass,
  temporaryHitPoints: character.hitPoints.temporary,
  creatureTypeId: stats.creatureTypeId,
  conditionSaveAdvantages: stats.conditionSaveAdvantages,
  rerollsOnes: stats.rerollsOnes,
  endures: stats.endures && spent[RELENTLESS_ENDURANCE] === undefined,
  saveAdvantages: raging ? [...stats.saveAdvantages, 'str'] : stats.saveAdvantages,
  defences: {
    immunities: [],
    resistances: raging ? [...stats.resistances, ...RAGE_RESISTANCES] : stats.resistances,
    vulnerabilities: [],
  },
  saveBonuses: Object.fromEntries(
    stats.savingThrows.map(({ abilityId, bonus }) => [abilityId, bonus]),
  ),
  attacks: stats.weaponAttacks.map(
    (weapon): FighterAttack => ({
      source: 'weapon',
      id: weapon.weaponId,
      name: weapon.name,
      bonus: weapon.bonus,
      reachFeet: weapon.reachFeet,
      normalFeet: weapon.normalFeet,
      longFeet: weapon.longFeet,
      byStrength: weapon.byStrength,
      sneaky: weapon.sneaky,
      damage: [
        {
          dice:
            raging && weapon.byStrength
              ? plusDamage(weapon.damage, stats.rageDamage)
              : weapon.damage,
          damageTypeId: weapon.damageTypeId,
        },
        ...(weapon.extraDamage ?? []).flatMap(extraDamage),
      ],
    }),
  ),
});

/**
 * The fighters of a campaign: a character from its sheet, a creature of the bestiary from its stat block, and any
 * other token plain. A sheet that cannot be read leaves its character plain.
 */
export function createServerFighters(
  api: ServerFightersApi,
  profiles: RuleProfiles,
  statsOf: CombatStatsOf,
): Fighters {
  async function spentFeatures(
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, SpentFeatures>> {
    if (ids.length === 0) return new Map();
    const { data, error } = await api
      .from('character_wear')
      .select(SPENT_COLUMNS)
      .in('character_id', ids);
    if (error || data === null) throw new Error('wear lookup failed');
    return new Map(data.map((row) => [row.character_id, row.spent_features]));
  }

  async function sheetsOf(
    { campaignId, profileId }: FightTable,
    tokens: readonly BoardToken[],
    profile: RuleProfile,
  ): Promise<ReadonlyMap<string, Fighter>> {
    const stats = statsOf(profileId);
    const ids = tokens.flatMap(({ characterId }) => (characterId ? [characterId] : []));
    if (!stats || ids.length === 0) return new Map();
    const { data, error } = await api
      .from('characters')
      .select(SHEET_COLUMNS)
      .in('id', ids)
      .eq('profile_id', profileId);
    if (error || data === null) throw new Error('sheet lookup failed');
    const sheets = data.flatMap((row) => {
      const character = sheetCharacter(row);
      return character ? [{ id: row.id, character }] : [];
    });
    const makers = sheets.filter(({ character }) => character.homebrew !== undefined);
    const tableOf =
      makers.length === 0
        ? (): HomebrewTable => ({ campaignId, humanGm: false, rulings: [] })
        : await homebrewTables(
            api,
            campaignId,
            makers.map(({ id }) => id),
          );
    const fighting = sheets.map(({ id, character }) => ({
      id,
      character,
      stats: stats(character, profile, tableOf(id)),
    }));
    const spent = await spentFeatures(
      fighting
        .filter(({ stats: { features } }) => features.some(({ counter }) => counter !== null))
        .map(({ id }) => id),
    );
    const raging = new Set(
      tokens
        .filter(({ conditions }) => conditions.includes(RAGING))
        .map(({ characterId }) => characterId),
    );
    return new Map(
      fighting.map(({ id, character, stats: known }): [string, Fighter] => [
        id,
        characterOf(character, known, spent.get(id) ?? {}, raging.has(id)),
      ]),
    );
  }

  return {
    async of(table, tokens) {
      const profile = await profiles.load(table.profileId);
      const sheets = profile ? await sheetsOf(table, tokens, profile) : new Map();
      const creature = (monsterId: string | null): Fighter => {
        const found = profile?.monsters.find(({ id }) => id === monsterId);
        return found ? creatureOf(found) : PLAIN;
      };
      return new Map(
        tokens.map(({ id, characterId, monsterId }): [string, Fighter] => [
          id,
          characterId === null ? creature(monsterId) : (sheets.get(characterId) ?? PLAIN),
        ]),
      );
    },
  };
}
