import type {
  CombatEffect,
  CombatEffectKind,
  CombatRoll,
  Signature,
} from '../../application/gamelog/combatEvents';
import type { GameEvent } from '../../application/gamelog/GameEvent';

export const MAP = { width: 10, height: 7 };

export type DemoToken = Signature & { x: number; y: number; css: string };

const archer: DemoToken = { tokenId: 'archer', name: 'Arquera', x: 1, y: 3, css: 'ally' };
const fighter: DemoToken = { tokenId: 'fighter', name: 'Guerrero', x: 5, y: 3, css: 'ally' };
const orc: DemoToken = { tokenId: 'orc', name: 'Orco', x: 6, y: 3, css: 'foe' };
const goblinNorth: DemoToken = { tokenId: 'goblin-n', name: 'Goblin', x: 7, y: 1, css: 'foe' };
const goblinSouth: DemoToken = { tokenId: 'goblin-s', name: 'Goblin', x: 7, y: 5, css: 'foe' };

export const DEMO_TOKENS: readonly DemoToken[] = [archer, fighter, orc, goblinNorth, goblinSouth];

const who = ({ tokenId, name }: DemoToken): Signature => ({ tokenId, name });

/** The lines of one effect, numbered from `seq`, as the table's record would hold them. */
export type Demo = {
  id: string;
  label: string;
  lines(seq: number): readonly GameEvent[];
};

const line = (seq: number, content: GameEvent['content']): GameEvent => ({
  seq,
  actor: { kind: 'ai_gm' },
  visibility: 'all',
  createdAt: new Date(0).toISOString(),
  content,
});

type Blow = {
  by: DemoToken;
  range: 'melee' | 'ranged';
  type: string;
  outcome: 'hit' | 'miss' | 'crit';
};

function attack({ by, range, type, outcome }: Blow): Demo['lines'] {
  return (seq) => {
    const landed = outcome !== 'miss';
    const roll: CombatRoll = {
      kind: 'combat_roll',
      rollId: `fx${seq.toString(16).padStart(2, '0')}`,
      what: 'attack',
      who: who(by),
      spec: '1d20+5',
      total: outcome === 'crit' ? 25 : landed ? 17 : 6,
      natural: outcome === 'crit' ? 20 : landed ? 12 : 1,
      target: who(orc),
      outcome,
      range,
      damageTypeId: type,
      ...(landed
        ? {
            damage: {
              rollId: `fy${seq.toString(16).padStart(2, '0')}`,
              spec: '1d8+3',
              total: outcome === 'crit' ? 14 : 7,
              damageTypeId: type,
            },
          }
        : {}),
    };
    return [line(seq, roll)];
  };
}

function effect(
  seq: number,
  what: CombatEffectKind,
  target: DemoToken,
  rest: Partial<CombatEffect> = {},
) {
  return line(seq, { kind: 'combat_effect', what, who: who(target), ...rest });
}

/** Damage to each creature by the caster, which the table reads as one area. */
function area(type: string): Demo['lines'] {
  return (seq) =>
    [orc, goblinNorth, goblinSouth].map((target, index) =>
      effect(seq + index, 'damage', target, {
        by: who(archer),
        amount: 9 - index * 2,
        damageTypeId: type,
      }),
    );
}

export const DEMOS: readonly Demo[] = [
  {
    id: 'arrow-hit',
    label: 'Flecha (acierto)',
    lines: attack({ by: archer, range: 'ranged', type: 'piercing', outcome: 'hit' }),
  },
  {
    id: 'arrow-miss',
    label: 'Flecha (fallo)',
    lines: attack({ by: archer, range: 'ranged', type: 'piercing', outcome: 'miss' }),
  },
  {
    id: 'arrow-crit',
    label: 'Flecha (crítico)',
    lines: attack({ by: archer, range: 'ranged', type: 'piercing', outcome: 'crit' }),
  },
  {
    id: 'thrown-hit',
    label: 'Arma arrojada (acierto)',
    lines: attack({ by: archer, range: 'ranged', type: 'slashing', outcome: 'hit' }),
  },
  {
    id: 'bolt-fire',
    label: 'Rayo de fuego (acierto)',
    lines: attack({ by: archer, range: 'ranged', type: 'fire', outcome: 'hit' }),
  },
  {
    id: 'bolt-lightning',
    label: 'Rayo eléctrico (acierto)',
    lines: attack({ by: archer, range: 'ranged', type: 'lightning', outcome: 'hit' }),
  },
  {
    id: 'bolt-cold',
    label: 'Rayo de frío (acierto)',
    lines: attack({ by: archer, range: 'ranged', type: 'cold', outcome: 'hit' }),
  },
  {
    id: 'bolt-miss',
    label: 'Rayo de fuego (fallo)',
    lines: attack({ by: archer, range: 'ranged', type: 'fire', outcome: 'miss' }),
  },
  {
    id: 'slash-hit',
    label: 'Espadazo (acierto)',
    lines: attack({ by: fighter, range: 'melee', type: 'slashing', outcome: 'hit' }),
  },
  {
    id: 'slash-miss',
    label: 'Golpe fallado',
    lines: attack({ by: fighter, range: 'melee', type: 'slashing', outcome: 'miss' }),
  },
  {
    id: 'slash-crit',
    label: 'Espadazo (crítico)',
    lines: attack({ by: fighter, range: 'melee', type: 'slashing', outcome: 'crit' }),
  },
  {
    id: 'thrust-hit',
    label: 'Estocada (acierto)',
    lines: attack({ by: fighter, range: 'melee', type: 'piercing', outcome: 'hit' }),
  },
  {
    id: 'bash-hit',
    label: 'Porrazo (acierto)',
    lines: attack({ by: fighter, range: 'melee', type: 'bludgeoning', outcome: 'hit' }),
  },
  {
    id: 'melee-fire',
    label: 'Golpe de fuego (acierto)',
    lines: attack({ by: fighter, range: 'melee', type: 'fire', outcome: 'hit' }),
  },
  { id: 'fireball', label: 'Bola de fuego (área)', lines: area('fire') },
  { id: 'lightning-area', label: 'Relámpago (área)', lines: area('lightning') },
  { id: 'cold-area', label: 'Cono de frío (área)', lines: area('cold') },
  { id: 'heal', label: 'Curación', lines: (seq) => [effect(seq, 'heal', fighter, { amount: 8 })] },
  {
    id: 'shield',
    label: 'Escudo (salvación superada)',
    lines: (seq) => [
      line(seq, {
        kind: 'combat_roll',
        rollId: `fz${seq.toString(16).padStart(2, '0')}`,
        what: 'save',
        who: who(orc),
        spec: '1d20+2',
        total: 16,
        outcome: 'success',
      }),
    ],
  },
  { id: 'fall', label: 'Caída (0 PG)', lines: (seq) => [effect(seq, 'down', orc)] },
  {
    id: 'kill',
    label: 'Espadazo que derriba',
    lines: (seq) => [
      ...attack({ by: fighter, range: 'melee', type: 'slashing', outcome: 'hit' })(seq),
      effect(seq + 1, 'down', orc),
    ],
  },
];
