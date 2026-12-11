import {
  adjustHitPoints,
  MAX_TEMPORARY_HIT_POINTS,
  withCurrentHitPoints,
  withTemporaryHitPoints,
} from '../../../../application/character/sheet/edits';
import { hitPointsAnnouncement } from '../../../../application/character/sheet/messages';
import { Facts } from '../../compendium/parts';
import type { BlockProps } from './blocks';
import { NumberField } from './NumberField';

const STEPS: readonly { delta: number; label: string; text: string }[] = [
  { delta: -5, label: 'Quitar 5 puntos de golpe', text: '−5' },
  { delta: -1, label: 'Quitar 1 punto de golpe', text: '−1' },
  { delta: 1, label: 'Sumar 1 punto de golpe', text: '+1' },
  { delta: 5, label: 'Sumar 5 puntos de golpe', text: '+5' },
];

export function Combat({ model, character, change }: BlockProps) {
  const { combat } = model;
  const { current, temporary } = character.hitPoints;
  const maximum = combat.maxHitPoints;
  return (
    <section class="sheet-block sheet-combat" aria-labelledby="sheet-combat">
      <h2 id="sheet-combat">Combate</h2>
      <div class="sheet-hp">
        <p class="sheet-hp-figure">
          <span class="sheet-hp-label">Puntos de golpe</span>
          <strong class="sheet-big">{current}</strong>
          <span class="sheet-hp-max">de {maximum}</span>
          {temporary > 0 ? <span class="sheet-hp-temp">+{temporary} temporales</span> : null}
        </p>
        <p class="visually-hidden" role="status">
          {hitPointsAnnouncement(current, maximum, temporary)}
        </p>
        <div class="sheet-hp-buttons no-print">
          {STEPS.map(({ delta, label, text }) => (
            <button
              key={delta}
              type="button"
              class="button button-quiet sheet-hp-button"
              aria-label={label}
              onClick={() => change((found) => adjustHitPoints(found, maximum, delta))}
            >
              {text}
            </button>
          ))}
        </div>
        <div class="sheet-hp-fields no-print">
          <NumberField
            id="hp-current"
            label="Puntos de golpe actuales"
            value={current}
            min={0}
            max={maximum}
            onCommit={(value) => change((found) => withCurrentHitPoints(found, maximum, value))}
          />
          <NumberField
            id="hp-temporary"
            label="Puntos de golpe temporales"
            value={temporary}
            min={0}
            max={MAX_TEMPORARY_HIT_POINTS}
            onCommit={(value) => change((found) => withTemporaryHitPoints(found, value))}
          />
        </div>
      </div>
      <ul class="sheet-stats">
        <li>
          <span>Clase de armadura</span>
          <strong class="sheet-big">{combat.armorClass}</strong>
          <small>{combat.armorSource}</small>
        </li>
        <li>
          <span>Iniciativa</span>
          <strong class="sheet-big">{combat.initiative}</strong>
        </li>
        <li>
          <span>Velocidad</span>
          <strong class="sheet-big">{combat.speed}</strong>
        </li>
        <li>
          <span>Competencia</span>
          <strong class="sheet-big">{combat.proficiencyBonus}</strong>
        </li>
      </ul>
      <Facts facts={[['Dado de golpe', combat.hitDice]]} />
      {combat.armorWarning === null ? null : <p class="wz-notice">{combat.armorWarning}</p>}
      {combat.stealthWarning === null ? null : <p class="wz-notice">{combat.stealthWarning}</p>}
    </section>
  );
}
