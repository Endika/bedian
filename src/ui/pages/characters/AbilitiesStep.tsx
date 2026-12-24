import {
  baseScores,
  diceView,
  pointBuyStatus,
  rolledOf,
  scoreValues,
  suggestedSlots,
} from '../../../application/character/wizard/abilities';
import { increasesOf } from '../../../application/character/wizard/build';
import { ABILITY_IDS, type AbilityMethod } from '../../../application/character/wizard/draft';
import { backgroundOf } from '../../../application/character/wizard/origin';
import { formatSigned, nameOf } from '../../../application/compendium/format';
import { andList } from '../../../application/shared/lists';
import { abilityModifier } from '../../../domain/rules/abilityModifier';
import { ChoiceGroup, Notice, SelectField } from './controls';
import type { StepProps } from './stepProps';

const METHODS: readonly { id: AbilityMethod; label: string; detail: string }[] = [
  {
    id: 'standard-array',
    label: 'Reparto estándar',
    detail: 'Asigna a cada característica una cifra de una lista fija. Sin sorpresas.',
  },
  {
    id: 'point-buy',
    label: 'Compra por puntos',
    detail: 'Reparte un presupuesto de puntos: más puntos cuestan más cuanto más alta es la cifra.',
  },
  {
    id: 'rolled',
    label: 'Tirada de dados',
    detail:
      'Tira los dados y reparte los resultados. Puede salir mejor o peor que el reparto estándar.',
  },
];

function Dice({ profile, draft }: Pick<StepProps, 'profile' | 'draft'>) {
  const { keepHighest } = profile.abilityScoreGeneration.random;
  const { dice, scores } = rolledOf(draft, profile);
  return (
    <section class="wz-detail" aria-label="Tu tirada">
      <h3>Tu tirada</h3>
      <p class="wz-hint">
        Los dados ya han rodado y no cambian aunque recargues. Cuenta la suma de los {keepHighest}{' '}
        más altos; el dado tachado no cuenta.
      </p>
      <ol class="wz-rolls">
        {dice.map((set, index) => (
          <li key={index}>
            <span class="wz-roll-label">Tirada {index + 1}</span>
            <span class="wz-dice">
              {diceView(set, keepHighest).map((die, position) => (
                <span key={position} class={die.dropped ? 'wz-die wz-die-dropped' : 'wz-die'}>
                  {die.value}
                  {die.dropped ? <span class="visually-hidden"> (descartado)</span> : null}
                </span>
              ))}
            </span>
            <strong class="wz-roll-total">= {scores[index]}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function AbilitiesStep({ profile, draft, dispatch }: StepProps) {
  const background = backgroundOf(profile, draft.backgroundId);
  const scores = baseScores(draft, profile);
  const values = scoreValues(draft, profile);
  const increases = background === null ? {} : increasesOf(draft, background);
  const status = draft.method === 'point-buy' ? pointBuyStatus(draft, profile) : null;
  const suggestion = suggestedSlots(draft.classId, profile);
  const rolled = draft.method === 'rolled';
  return (
    <>
      <ChoiceGroup
        legend="Método"
        name="method"
        hint="Elige cómo se generan tus seis características."
        value={draft.method}
        options={METHODS}
        onChange={(method) => dispatch({ type: 'set-method', method: method as AbilityMethod })}
      />
      {rolled ? <Dice profile={profile} draft={draft} /> : null}
      {status === null ? null : (
        <p class="wz-budget">
          Puntos gastados: {status.spent} de {status.budget}. Te quedan {status.remaining}.
        </p>
      )}
      {draft.method === 'standard-array' && suggestion !== null ? (
        <button
          type="button"
          class="button button-quiet"
          onClick={() => dispatch({ type: 'use-suggested-scores' })}
        >
          Usar el reparto recomendado para tu clase
        </button>
      ) : null}
      <table class="abilities wz-abilities">
        <caption class="visually-hidden">Características de tu personaje</caption>
        <thead>
          <tr>
            <th scope="col">Característica</th>
            <th scope="col">Base</th>
            <th scope="col">Trasfondo</th>
            <th scope="col">Total</th>
            <th scope="col">Mod.</th>
          </tr>
        </thead>
        <tbody>
          {ABILITY_IDS.map((id) => {
            const name = nameOf(profile.abilities, id);
            const base = scores[id];
            const bonus = increases[id];
            const total = base === null ? null : Math.min(20, base + (bonus ?? 0));
            return (
              <tr key={id}>
                <th scope="row">{name}</th>
                <td>
                  {status === null ? (
                    <select
                      class="control"
                      aria-label={`Puntuación base de ${name}`}
                      value={draft.slots[id] === null ? '' : String(draft.slots[id])}
                      onChange={(event) =>
                        dispatch({
                          type: 'assign-score',
                          abilityId: id,
                          slot:
                            event.currentTarget.value === ''
                              ? null
                              : Number(event.currentTarget.value),
                        })
                      }
                    >
                      <option value="">Sin asignar</option>
                      {values.map((value, slot) => {
                        const holder = ABILITY_IDS.find(
                          (other) => other !== id && draft.slots[other] === slot,
                        );
                        return (
                          <option key={slot} value={slot} disabled={holder !== undefined}>
                            {rolled ? `Tirada ${slot + 1}: ${value}` : value}
                            {holder === undefined ? '' : ' (en uso)'}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <span class="wz-stepper">
                      <button
                        type="button"
                        class="button button-quiet"
                        aria-label={`Bajar ${name}`}
                        disabled={!status.canLower[id]}
                        onClick={() =>
                          dispatch({ type: 'adjust-point-buy', abilityId: id, direction: -1 })
                        }
                      >
                        −
                      </button>
                      <output aria-label={`${name} base`}>{draft.pointBuy[id]}</output>
                      <button
                        type="button"
                        class="button button-quiet"
                        aria-label={`Subir ${name}`}
                        disabled={!status.canRaise[id]}
                        onClick={() =>
                          dispatch({ type: 'adjust-point-buy', abilityId: id, direction: 1 })
                        }
                      >
                        +
                      </button>
                    </span>
                  )}
                </td>
                <td>{bonus === undefined ? '—' : `+${bonus}`}</td>
                <td>{total === null ? '—' : total}</td>
                <td>{total === null ? '—' : formatSigned(abilityModifier(total))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {background === null ? (
        <Notice>
          Elige un trasfondo en el paso de origen para repartir su mejora de características.
        </Notice>
      ) : (
        <>
          <ChoiceGroup
            legend="Mejora de tu trasfondo"
            name="increase-mode"
            hint={`Tu trasfondo mejora ${andList(
              background.abilityOptions.map((id) => nameOf(profile.abilities, id)),
            )}.`}
            value={draft.increaseMode}
            compact
            options={[
              { id: 'two-one', label: '+2 a una y +1 a otra' },
              { id: 'one-one-one', label: '+1 a las tres' },
            ]}
            onChange={(mode) =>
              dispatch({ type: 'set-increase-mode', mode: mode as 'two-one' | 'one-one-one' })
            }
          />
          {draft.increaseMode === 'two-one' ? (
            <div class="wz-pair">
              {(
                [
                  ['plus-two', 'increase-two', '+2 a', draft.increasePlusTwo],
                  ['plus-one', 'increase-one', '+1 a', draft.increasePlusOne],
                ] as const
              ).map(([which, id, label, value]) => (
                <SelectField
                  key={which}
                  id={id}
                  label={label}
                  value={value}
                  empty="Elige una característica"
                  options={background.abilityOptions.map((ability) => ({
                    id: ability,
                    label: nameOf(profile.abilities, ability),
                    disabled:
                      ability ===
                      (which === 'plus-two' ? draft.increasePlusOne : draft.increasePlusTwo),
                  }))}
                  onChange={(abilityId) =>
                    dispatch({
                      type: 'set-increase',
                      which,
                      abilityId: abilityId as (typeof background.abilityOptions)[number] | null,
                    })
                  }
                />
              ))}
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
