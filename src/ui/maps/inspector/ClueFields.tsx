import { useEffect, useState } from 'preact/hooks';
import { CLUE_SENSE_HELP, clueReachText } from '../../../application/board/editor/clueHelp';
import { setZoneClue } from '../../../application/board/editor/commands/zones';
import { EDITOR_DISTANCE_UNIT } from '../../../application/board/editor/entities';
import { CLUE_SENSE_LABELS } from '../../../application/board/secrets/clueWords';
import { sameClue } from '../../../domain/board/clues';
import {
  CLUE_SENSES,
  type Clue,
  type ClueSense,
  DEFAULT_CLUE_FEET,
  type GridMap,
  MAX_CLUE_FEET,
  MAX_CLUE_LENGTH,
  MIN_CLUE_FEET,
  type Zone,
} from '../../../domain/board/GridMap';
import { distanceStep, distanceUnitName } from '../../../domain/campaign/distanceUnit';
import { distances, NumberField, Segmented, TextField } from './fields';
import type { Edits, Refusal } from './useEdits';

const DEFAULT_CLUE: Pick<Clue, 'sense' | 'feet'> = { sense: 'sight', feet: DEFAULT_CLUE_FEET };

/**
 * The words a trap or a secret gives to whoever finds it, the sense that catches them and how far from the zone it
 * does. Without words there is no clue, so the sense and the distance wait, and are used when the words come.
 */
export function ClueFields({ map, zone, put }: { map: GridMap; zone: Zone; put: Edits['put'] }) {
  const [waiting, setWaiting] = useState(DEFAULT_CLUE);
  useEffect(() => setWaiting(DEFAULT_CLUE), [zone.id]);
  const { clue } = zone;
  const sense = clue?.sense ?? waiting.sense;
  const feet = clue?.feet ?? waiting.feet;
  const write = (next: Clue | null): Refusal =>
    put(
      setZoneClue(map, zone.id, next),
      next === null ? clue !== undefined : !sameClue(clue, next),
    );
  const change = (patch: Partial<Pick<Clue, 'sense' | 'feet'>>): Refusal => {
    if (clue === undefined) {
      setWaiting({ sense, feet, ...patch });
      return null;
    }
    return write({ ...clue, ...patch });
  };
  return (
    <>
      <h3 class="inspector-subhead">Pista al notarlo</h3>
      <TextField
        label="Palabras (vacío si no dice nada)"
        value={clue?.text ?? ''}
        max={MAX_CLUE_LENGTH}
        optional
        onCommit={(text) => write(text.trim() === '' ? null : { text: text.trim(), sense, feet })}
      />
      <Segmented<ClueSense>
        label="Se nota con"
        value={sense}
        options={CLUE_SENSES.map((value) => ({ value, label: CLUE_SENSE_LABELS[value] }))}
        onCommit={(next) => change({ sense: next })}
      />
      <p class="tool-hint">{CLUE_SENSE_HELP[sense]}</p>
      <NumberField
        label={`Distancia (${distanceUnitName(EDITOR_DISTANCE_UNIT)})`}
        value={feet}
        min={MIN_CLUE_FEET}
        max={MAX_CLUE_FEET}
        step={distanceStep(EDITOR_DISTANCE_UNIT)}
        codec={distances(EDITOR_DISTANCE_UNIT)}
        onCommit={(next) => change({ feet: next as number })}
      />
      <p class="tool-hint">{clueReachText(feet, map.cellFeet, EDITOR_DISTANCE_UNIT)}</p>
    </>
  );
}
