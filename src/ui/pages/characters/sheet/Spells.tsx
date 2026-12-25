import type { SheetCounter, SheetSpell } from '../../../../application/character/sheet/sheetSpells';
import { andList } from '../../../../application/shared/lists';
import { PACT_SLOTS, type SlotPool, withSpentSlots } from '../../../../domain/character/spellSlots';
import { Facts } from '../../compendium/parts';
import { RichText } from '../../compendium/RichText';
import type { BlockProps, Change } from './blocks';

function SpellList({
  title,
  spells,
}: {
  readonly title: string;
  readonly spells: readonly SheetSpell[];
}) {
  if (spells.length === 0) return null;
  return (
    <div class="sheet-spell-list">
      <h4>{title}</h4>
      {spells.map((spell) => (
        <details key={spell.id} class="sheet-more">
          <summary>
            {spell.name} <small>{spell.subtitle}</small>
          </summary>
          <Facts
            facts={[
              ['Tiempo de lanzamiento', spell.castingTime],
              ['Alcance', spell.range],
            ]}
          />
          <RichText text={spell.description} />
        </details>
      ))}
    </div>
  );
}

type Counted = SheetCounter & {
  /** What one of them is called in the labels of the buttons. */
  readonly one: string;
};

const slotCount = ({ key, level, total, left }: SlotPool): Counted => ({
  key,
  title: key === PACT_SLOTS ? `Pacto, nivel ${level}` : `Nivel ${level}`,
  total,
  left,
  one: 'un espacio',
});

/** Something counted between rests: how much is left, and a button to spend one and another to get it back. */
function Count({ of, change }: { readonly of: Counted; readonly change: Change }) {
  const { key, title, total, left, one } = of;
  const spend = (count: number) =>
    change((found) => withSpentSlots(found, key, total - left + count));
  return (
    <>
      <span>{title}</span>
      <strong class="sheet-big">
        {left} <small>de {total}</small>
      </strong>
      <span class="sheet-slot-buttons no-print">
        <button
          type="button"
          class="button button-quiet"
          aria-label={`Gastar ${one}: ${title}`}
          disabled={left === 0}
          onClick={() => spend(1)}
        >
          −
        </button>
        <button
          type="button"
          class="button button-quiet"
          aria-label={`Recuperar ${one}: ${title}`}
          disabled={left === total}
          onClick={() => spend(-1)}
        >
          +
        </button>
      </span>
    </>
  );
}

function Counts({
  label,
  counts,
  change,
}: {
  readonly label: string;
  readonly counts: readonly Counted[];
  readonly change: Change;
}) {
  if (counts.length === 0) return null;
  return (
    <ul class="sheet-slots" aria-label={label}>
      {counts.map((one) => (
        <li key={one.key}>
          <Count of={one} change={change} />
        </li>
      ))}
    </ul>
  );
}

export function Spells({ model, change }: BlockProps) {
  const { groups, slots, counters, atWill, blocked } = model.spellcasting;
  return (
    <section class="sheet-block" aria-labelledby="sheet-spells">
      <h2 id="sheet-spells">Conjuros</h2>
      {blocked ? <p class="wz-notice">Con esta armadura no puedes lanzar conjuros.</p> : null}
      <Counts label="Espacios de conjuro" counts={slots.map(slotCount)} change={change} />
      <Counts
        label="Otros usos"
        counts={counters.map((counter) => ({ ...counter, one: 'un uso' }))}
        change={change}
      />
      {atWill.length === 0 ? null : (
        <p>Sin gastar espacio, siempre que quieras: {andList(atWill)}.</p>
      )}
      {groups.map((group) => (
        <div key={group.id} class="sheet-spell-group">
          <h3>{group.title}</h3>
          <Facts
            facts={[
              ['Aptitud mágica', group.ability],
              ['CD de salvación', group.saveDc === null ? null : String(group.saveDc)],
              ['Ataque con conjuros', group.attackBonus],
            ]}
          />
          <SpellList title="Trucos" spells={group.cantrips} />
          <SpellList title="Siempre preparados" spells={group.granted} />
          <SpellList title="Preparados" spells={group.prepared} />
          <SpellList title="Libro de conjuros" spells={group.spellbook} />
        </div>
      ))}
    </section>
  );
}
