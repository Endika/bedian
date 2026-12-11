import type { SheetSpell } from '../../../../application/character/sheet/sheetSpells';
import { Facts } from '../../compendium/parts';
import { RichText } from '../../compendium/RichText';
import type { BlockProps } from './blocks';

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

export function Spells({ model }: BlockProps) {
  const { groups, slots, pact, blocked } = model.spellcasting;
  return (
    <section class="sheet-block" aria-labelledby="sheet-spells">
      <h2 id="sheet-spells">Conjuros</h2>
      {blocked ? <p class="wz-notice">Con esta armadura no puedes lanzar conjuros.</p> : null}
      {slots.length === 0 && pact === null ? null : (
        <ul class="sheet-slots" aria-label="Espacios de conjuro">
          {slots.map(({ level, count }) => (
            <li key={level}>
              <span>Nivel {level}</span>
              <strong class="sheet-big">{count}</strong>
            </li>
          ))}
          {pact === null ? null : (
            <li>
              <span>Pacto, nivel {pact.level}</span>
              <strong class="sheet-big">{pact.count}</strong>
            </li>
          )}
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
