import type { SheetSpell } from '../../../../application/character/sheet/sheetSpells';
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

/** The slots of one level: how many are left, and a button to spend one and another to get it back. */
function Slots({ pool, change }: { readonly pool: SlotPool; readonly change: Change }) {
  const { key, level, total, left } = pool;
  const title = key === PACT_SLOTS ? `Pacto, nivel ${level}` : `Nivel ${level}`;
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
          aria-label={`Gastar un espacio: ${title}`}
          disabled={left === 0}
          onClick={() => spend(1)}
        >
          −
        </button>
        <button
          type="button"
          class="button button-quiet"
          aria-label={`Recuperar un espacio: ${title}`}
          disabled={left === total}
          onClick={() => spend(-1)}
        >
          +
        </button>
      </span>
    </>
  );
}

export function Spells({ model, change }: BlockProps) {
  const { groups, slots, blocked } = model.spellcasting;
  return (
    <section class="sheet-block" aria-labelledby="sheet-spells">
      <h2 id="sheet-spells">Conjuros</h2>
      {blocked ? <p class="wz-notice">Con esta armadura no puedes lanzar conjuros.</p> : null}
      {slots.length === 0 ? null : (
        <ul class="sheet-slots" aria-label="Espacios de conjuro">
          {slots.map((pool) => (
            <li key={pool.key}>
              <Slots pool={pool} change={change} />
            </li>
          ))}
        </ul>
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
