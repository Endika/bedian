import type { ComponentChildren } from 'preact';
import type { SheetModel } from '../../../../application/character/sheet/sheetModel';
import type {
  SheetSpell,
  SheetSpellGroup,
} from '../../../../application/character/sheet/sheetSpells';
import { andList } from '../../../../application/shared/lists';
import type { Character } from '../../../../domain/character/Character';
import { Facts } from '../../compendium/parts';
import { NamedText } from '../../compendium/RichText';
import { MARKS } from './Scores';
import { slotCount } from './Spells';
import './printed.css';

type Props = {
  readonly model: SheetModel;
  readonly character: Character;
  readonly portrait: string | null;
};

function Box({
  title,
  legend = null,
  children,
}: {
  title: string;
  /** What the marks of its rows mean. */
  legend?: string | null;
  children: ComponentChildren;
}) {
  return (
    <section class="printed-box">
      <h2>
        {title}
        {legend === null ? null : <small>{legend}</small>}
      </h2>
      {children}
    </section>
  );
}

function Head({ model, portrait }: Omit<Props, 'character'>) {
  const { name, identity, experience } = model;
  return (
    <header class="printed-head">
      {portrait === null ? null : <img src={portrait} alt={`Retrato de ${name}`} />}
      <div>
        <h1>{name}</h1>
        <p>{identity.line}</p>
        <p>
          <strong>Nivel {identity.level}</strong> · {experience.current} PX
        </p>
      </div>
    </header>
  );
}

function Figures({ model: { combat }, character: { hitPoints } }: Omit<Props, 'portrait'>) {
  const figures: readonly (readonly [string, string | number])[] = [
    ['Clase de armadura', combat.armorClass],
    ['Puntos de golpe', `${hitPoints.current} / ${combat.maxHitPoints}`],
    ...(hitPoints.temporary > 0 ? [['PG temporales', hitPoints.temporary] as const] : []),
    ['Iniciativa', combat.initiative],
    ['Velocidad', combat.speed],
    ['Dado de golpe', combat.hitDice],
    ['Competencia', combat.proficiencyBonus],
    ['Percepción pasiva', combat.passivePerception],
  ];
  return (
    <ul class="printed-figures">
      {figures.map(([label, value]) => (
        <li key={label}>
          <strong>{value}</strong>
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}

function Abilities({ model }: Pick<Props, 'model'>) {
  return (
    <ul class="printed-abilities">
      {model.abilities.map(({ id, name, score, modifier }) => {
        const save = model.savingThrows.find((one) => one.id === id);
        return (
          <li key={id}>
            <span class="printed-ability-name">{name}</span>
            <strong>{modifier}</strong>
            <span class="printed-score">{score}</span>
            {save === undefined ? null : (
              <span>
                {save.proficient ? '● ' : ''}Salvación {save.bonus}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const Skills = ({ model }: Pick<Props, 'model'>) => (
  <Box title="Habilidades" legend="● competencia · ◆ pericia">
    <ul class="printed-rows">
      {model.skills.map(({ id, name, ability, proficiency, bonus }) => (
        <li key={id}>
          <span class="printed-mark">{MARKS[proficiency].mark}</span>
          <span>
            {name} <small>({ability})</small>
          </span>
          <strong>{bonus}</strong>
        </li>
      ))}
    </ul>
  </Box>
);

function Belongings({ model, character }: Omit<Props, 'portrait'>) {
  const { keepsakes = [] } = character;
  const carried = [
    ...model.equipment.map(({ itemId, ...item }) => ({ ...item, key: itemId })),
    ...keepsakes.map((one) => ({ ...one, key: `keepsake-${one.name}`, equipped: false })),
  ];
  const coins = model.coins.filter(({ amount }) => amount > 0);
  return (
    <Box title="Equipo" legend="● equipado">
      <ul class="printed-rows">
        {carried.map(({ key, name, quantity, equipped }) => (
          <li key={key}>
            <span class="printed-mark">{equipped ? '●' : ''}</span>
            <span>{name}</span>
            <strong>{quantity > 1 ? `×${quantity}` : ''}</strong>
          </li>
        ))}
      </ul>
      {coins.length === 0 ? null : (
        <p>
          <strong>Monedas:</strong>{' '}
          {coins.map(({ amount, abbreviation }) => `${amount} ${abbreviation}`).join(' · ')}
        </p>
      )}
    </Box>
  );
}

function Creations({ model }: Pick<Props, 'model'>) {
  if (model.homebrew.length === 0) return null;
  return (
    <Box title="Creaciones">
      {model.homebrew.map((card) => (
        <div key={card.id} class="printed-entry">
          <h3>
            {card.equipped ? '● ' : ''}
            {card.name} <small>{card.casting ?? card.baseName}</small>
          </h3>
          <p>{[...card.effects, ...(card.uses === null ? [] : [card.uses])].join(' · ')}</p>
        </div>
      ))}
    </Box>
  );
}

function Personality({ model }: Pick<Props, 'model'>) {
  const written = [
    ...model.personality.map(({ label, text }) => ({ label, text })),
    { label: 'Notas', text: model.notes },
  ].filter(({ text }) => text !== '');
  if (written.length === 0) return null;
  return (
    <Box title="Personalidad y notas">
      <div class="printed-columns">
        {written.map(({ label, text }) => (
          <div key={label} class="printed-entry">
            <h3>{label}</h3>
            <p class="printed-written">{text}</p>
          </div>
        ))}
      </div>
    </Box>
  );
}

const Features = ({ model }: Pick<Props, 'model'>) => (
  <section class="printed-part">
    <h2>Rasgos</h2>
    <div class="printed-columns">
      {model.features.map((group) => (
        <div key={group.id}>
          <h3>{group.title}</h3>
          {group.features.map(({ id, name, description }) => (
            <NamedText key={id} name={name} text={description} />
          ))}
        </div>
      ))}
    </div>
  </section>
);

function SpellRows({ title, spells }: { title: string; spells: readonly SheetSpell[] }) {
  if (spells.length === 0) return null;
  return (
    <tbody>
      <tr>
        <th colSpan={4} scope="rowgroup">
          {title}
        </th>
      </tr>
      {spells.map((spell) => (
        <tr key={spell.id}>
          <td>
            <strong>{spell.name}</strong>
          </td>
          <td>{spell.subtitle}</td>
          <td>{spell.castingTime}</td>
          <td>{spell.range}</td>
        </tr>
      ))}
    </tbody>
  );
}

const SpellGroup = ({ group }: { group: SheetSpellGroup }) => (
  <div>
    <h3>{group.title}</h3>
    <Facts
      facts={[
        ['Aptitud mágica', group.ability],
        ['CD de salvación', group.saveDc],
        ['Ataque con conjuros', group.attackBonus],
      ]}
    />
    <table class="printed-spells">
      <thead>
        <tr>
          <th scope="col">Conjuro</th>
          <th scope="col">Nivel y escuela</th>
          <th scope="col">Lanzamiento</th>
          <th scope="col">Alcance</th>
        </tr>
      </thead>
      <SpellRows title="Trucos" spells={group.cantrips} />
      <SpellRows title="Siempre preparados" spells={group.granted} />
      <SpellRows title="Preparados" spells={group.prepared} />
      <SpellRows title="Libro de conjuros" spells={group.spellbook} />
    </table>
  </div>
);

function Spells({ model }: Pick<Props, 'model'>) {
  const { groups, slots, counters, atWill } = model.spellcasting;
  const counts = [...slots.map(slotCount), ...counters];
  return (
    <section class="printed-part">
      <h2>Conjuros{counts.length === 0 ? null : <small>● gastado · ○ disponible</small>}</h2>
      <ul class="printed-slots">
        {counts.map(({ key, title, total, left }) => (
          <li key={key}>
            {title} <span>{'●'.repeat(total - left) + '○'.repeat(left)}</span>
          </li>
        ))}
      </ul>
      {atWill.length === 0 ? null : (
        <p>Sin gastar espacio, siempre que quieras: {andList(atWill)}.</p>
      )}
      {groups.map((group) => (
        <SpellGroup key={group.id} group={group} />
      ))}
    </section>
  );
}

/** The sheet on paper: what is looked up while playing on the first page, and the rest behind it. */
export const PrintedSheet = ({ model, character, portrait }: Props) => (
  <article class="printed" hidden>
    <Head model={model} portrait={portrait} />
    <Figures model={model} character={character} />
    <Abilities model={model} />
    <div class="printed-body">
      <Skills model={model} />
      <Belongings model={model} character={character} />
      <div>
        <Box title="Competencias">
          <Facts
            facts={model.proficiencies.map(({ label, values }) => [label, values.join(', ')])}
          />
        </Box>
        <Creations model={model} />
      </div>
      <Personality model={model} />
    </div>
    <Features model={model} />
    {model.blocks.includes('spells') ? <Spells model={model} /> : null}
  </article>
);
