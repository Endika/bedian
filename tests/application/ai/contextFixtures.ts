import type { ContextBudget, ContextInput } from '../../../src/application/ai/buildContext';
import type { RollMessage } from '../../../src/application/dice/RollMessage';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { NO_BARS } from '../../../src/domain/board/tokenBars';
import { NO_CONDITIONS, NO_DEATH_SAVES } from '../../../src/domain/board/tokenConditions';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import type { CombatBrief } from '../../../src/domain/combat/CombatBrief';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { makeCharacter, srdProfile } from '../../domain/character/characterFixtures';

export const full = await srdProfile();

/** The profile cut down to a few entries, only to read its summary; it is too small to derive a sheet from. */
export const smallProfile = {
  ...full,
  abilities: full.abilities.slice(0, 2),
  skills: full.skills.slice(0, 2),
  classes: full.classes.filter((c) => c.id === 'fighter'),
  species: full.species.filter((s) => s.id === 'human'),
  conditions: full.conditions.slice(0, 2),
  damageTypes: full.damageTypes.slice(0, 2),
};

export const token = (overrides: Partial<BoardToken>): BoardToken => ({
  id: 't-1',
  side: 'party',
  ownerId: 'u-1',
  characterId: 'character-1',
  x: 3,
  y: 4,
  size: 1,
  category: 'medium',
  label: 'Aldara',
  ambientScript: null,
  monsterId: null,
  speedFeet: 30,
  darkvisionFeet: 0,
  light: null,
  visibleToParty: true,
  hidden: false,
  hpCurrent: null,
  hpMax: null,
  hpState: null,
  bars: NO_BARS,
  borderColor: null,
  noticeDc: null,
  conditions: NO_CONDITIONS,
  exhaustion: 0,
  deathSaves: NO_DEATH_SAVES,
  portraitAssetId: null,
  defaultPortrait: null,
  copyOf: null,
  cover: null,
  ...overrides,
});

export const roll = (overrides: Partial<RollMessage>): RollMessage => ({
  id: 'r-1',
  campaignId: 'c-1',
  actorId: 'character-1',
  actorTokenId: null,
  spec: '1d20+3',
  purpose: 'Stealth check',
  result: { dice: [], total: 15, success: null, hit: null },
  animSeed: 1,
  visibility: 'public',
  commitment: null,
  salt: null,
  source: 'server',
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

export const baseInput = (): ContextInput => ({
  profile: full,
  table: DEFAULT_TABLE_SETTINGS,
  dossier: makeDossier({ title: 'The Crypt', premise: 'A buried abbey.' }),
  party: [{ character: makeCharacter(), tokenId: 't-1' }],
  summaries: [{ session: 1, text: 'They met.' }],
  scene: {
    location: 'Nave',
    mapWidth: 20,
    mapHeight: 15,
    cellFeet: 5,
    tokens: [token({})],
    rolls: [],
    rollers: new Map(),
  },
  turns: [
    { author: 'Aldara', text: 'I open the door.' },
    { author: 'GM', text: 'It creaks.' },
  ],
});

export const HUGE: ContextBudget = { turns: 100000, summaries: 100000, total: 1000000 };

/** A combat of two slots, the second in turn with one goblin. */
export const combatBrief = (overrides: Partial<CombatBrief> = {}): CombatBrief => ({
  round: 2,
  slots: [
    { position: 1, name: 'Aldara', side: 'party', count: 1, current: false },
    { position: 2, name: 'Goblin', side: 'foe', count: 1, current: true },
  ],
  creatures: [
    {
      tokenId: 'g1',
      name: 'Goblin',
      hitPoints: { current: 5, max: 7 },
      armorClass: 15,
      conditions: [],
      resources: null,
      attacks: [],
      saves: [],
      sees: [],
    },
  ],
  ...overrides,
});
