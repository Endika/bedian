// Generated from src/application/character/homebrewDto.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  HomebrewEffect,
  HomebrewFoe,
  HomebrewItem,
  HomebrewOrigin,
  HomebrewRoll,
  HomebrewUses,
} from '../../domain/character/Homebrew.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import {
  boolean,
  integer,
  list,
  literal,
  nullable,
  type Parser,
  shape,
  string,
  tagged,
  withOptional,
} from '../../domain/shared/schema.ts';

const ability = literal<AbilityId>('str', 'dex', 'con', 'int', 'wis', 'cha');

const foe = tagged<HomebrewFoe>('kind', {
  type: shape({ kind: literal('type'), creatureTypeId: string }),
  words: shape({ kind: literal('words'), text: string }),
});

const roll = tagged<HomebrewRoll>('kind', {
  ability: shape({ kind: literal('ability'), abilityId: ability }),
  skill: shape({ kind: literal('skill'), skillId: string }),
  save: shape({ kind: literal('save'), abilityId: ability }),
});

const effect = tagged<HomebrewEffect>('kind', {
  attack: shape({ kind: literal('attack'), bonus: integer }),
  'armor-class': shape({ kind: literal('armor-class'), bonus: integer }),
  damage: shape({
    kind: literal('damage'),
    dice: string,
    damageTypeId: nullable(string),
    against: nullable(foe),
  }),
  healing: shape({ kind: literal('healing'), dice: string }),
  resistance: shape({ kind: literal('resistance'), damageTypeId: string }),
  advantage: shape({ kind: literal('advantage'), on: roll }),
  words: shape({ kind: literal('words'), text: string }),
});

const uses = tagged<HomebrewUses>('kind', {
  always: shape({ kind: literal('always') }),
  daily: shape({ kind: literal('daily'), spent: boolean }),
  charges: shape({
    kind: literal('charges'),
    maximum: integer,
    left: integer,
    whenSpent: literal('plain', 'gone', 'recharge'),
  }),
});

const origin = tagged<HomebrewOrigin>('kind', {
  campaign: shape({ kind: literal('campaign'), campaignId: string, campaignName: string }),
  earlier: shape({ kind: literal('earlier') }),
});

export const parseHomebrewItem: Parser<HomebrewItem> = withOptional(
  shape({
    id: string,
    name: string,
    baseItemId: string,
    equipped: boolean,
    effects: list(effect),
    cost: string,
    uses,
    origin,
    madeBy: string,
    madeOn: string,
    purpose: string,
    offRules: boolean,
  }),
  { baseKind: literal('spell'), imageAssetId: string },
);
