// Generated from src/domain/board/assertGridMap.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isPlainDamage } from '../dice/plainDamage.ts';
import { MAX_AREA_FEET } from './areaCells.ts';
import { isCleanText } from './cleanText.ts';
import { horizontalCount, verticalCount } from './edges.ts';
import { footprintCells } from './footprint.ts';
import {
  AMBIENCE_KINDS,
  type AmbienceLayer,
  CELL_FEET,
  CLUE_SENSES,
  CLUE_ZONE_KINDS,
  type Clue,
  DIAGONALS,
  FOOTPRINT_OF,
  type GridMap,
  MAX_CELL_PX,
  MAX_CLUE_FEET,
  MAX_CLUE_LENGTH,
  MAX_DC,
  MAX_ID_LENGTH,
  MAX_INTENSITY,
  MAX_LABEL_LENGTH,
  MAX_LIGHT_FEET,
  MAX_PROPS,
  MAX_SIDE,
  MAX_TOKEN_SIZE,
  MAX_ZONE_NAME_LENGTH,
  type MapToken,
  MIN_CELL_PX,
  MIN_CLUE_FEET,
  MIN_DC,
  MIN_INTENSITY,
  MIN_SIDE,
  type PlacedProp,
  PROP_ROTATIONS,
  TOKEN_SIDES,
  TRAP_ABILITIES,
  TRAP_ZONE_KINDS,
  type Trap,
  type Zone,
} from './GridMap.ts';
import { GridMapError, type GridMapReason } from './GridMapError.ts';
import { propCells, propProblem } from './props.ts';

const ASSET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLOR = /^#[0-9a-f]{6}$/i;

const isInteger = (value: number): boolean => Number.isInteger(value);
const inRange = (value: number, min: number, max: number): boolean =>
  isInteger(value) && value >= min && value <= max;
const isId = (value: string): boolean =>
  value.length >= 1 && value.length <= MAX_ID_LENGTH && isCleanText(value);
const lengthOf = (text: string): number => [...text].length;

function ensure(condition: boolean, reason: GridMapReason, subject: string): void {
  if (!condition) throw new GridMapError(reason, subject);
}

function assertClue({ kind, clue }: Zone, id: string): void {
  const { text, sense, feet } = clue as Clue;
  ensure(CLUE_ZONE_KINDS.includes(kind), 'zone-clue-invalid', id);
  ensure(
    inRange(lengthOf(text), 1, MAX_CLUE_LENGTH) && text.trim() !== '',
    'zone-clue-invalid',
    id,
  );
  ensure(isCleanText(text), 'text-invalid', id);
  ensure(CLUE_SENSES.includes(sense), 'zone-clue-invalid', id);
  ensure(inRange(feet, MIN_CLUE_FEET, MAX_CLUE_FEET), 'zone-clue-invalid', id);
}

function assertTrap({ kind, trap }: Zone, id: string): void {
  const { abilityId, dc, damage, damageTypeId, conditionId, burstFeet } = trap as Trap;
  ensure(TRAP_ZONE_KINDS.includes(kind), 'zone-trap-invalid', id);
  ensure(TRAP_ABILITIES.includes(abilityId), 'zone-trap-invalid', id);
  ensure(inRange(dc, MIN_DC, MAX_DC), 'zone-trap-invalid', id);
  ensure(
    damage === null
      ? damageTypeId === null
      : isPlainDamage(damage) && damageTypeId !== null && isId(damageTypeId),
    'zone-trap-invalid',
    id,
  );
  ensure(conditionId === null || isId(conditionId), 'zone-trap-invalid', id);
  ensure(burstFeet === undefined || inRange(burstFeet, 1, MAX_AREA_FEET), 'zone-trap-invalid', id);
}

function assertZone(zone: Zone, cellCount: number): void {
  const { id } = zone;
  ensure(
    inRange(lengthOf(zone.name), 1, MAX_ZONE_NAME_LENGTH) && zone.name.trim() !== '',
    'zone-name-invalid',
    id,
  );
  ensure(isCleanText(zone.name), 'text-invalid', id);
  ensure(zone.dc === null || inRange(zone.dc, MIN_DC, MAX_DC), 'zone-dc-invalid', id);
  ensure(zone.skillId === null || isId(zone.skillId), 'zone-skill-invalid', id);
  if (zone.clue !== undefined) assertClue(zone, id);
  if (zone.trap !== undefined) assertTrap(zone, id);
  ensure(zone.cells.length > 0, 'zone-empty', id);
  let before = -1;
  for (const cell of zone.cells) {
    ensure(inRange(cell, 0, cellCount - 1), 'zone-cell-outside', id);
    ensure(cell >= before, 'zone-cells-unsorted', id);
    ensure(cell !== before, 'zone-cell-duplicate', id);
    before = cell;
  }
}

function assertAmbience(layer: AmbienceLayer, cellCount: number, taken: Set<number>[]): void {
  const { id } = layer;
  ensure(AMBIENCE_KINDS.includes(layer.kind), 'ambience-kind-invalid', id);
  ensure(inRange(layer.intensity, MIN_INTENSITY, MAX_INTENSITY), 'ambience-intensity-invalid', id);
  ensure(layer.cells.length > 0, 'ambience-empty', id);
  const ofKind = taken[AMBIENCE_KINDS.indexOf(layer.kind)] as Set<number>;
  let before = -1;
  for (const cell of layer.cells) {
    ensure(inRange(cell, 0, cellCount - 1), 'ambience-cell-outside', id);
    ensure(cell >= before, 'ambience-cells-unsorted', id);
    ensure(cell !== before, 'ambience-cell-duplicate', id);
    ensure(!ofKind.has(cell), 'ambience-overlap', id);
    ofKind.add(cell);
    before = cell;
  }
}

function assertToken(token: MapToken, width: number, height: number): void {
  const { id } = token;
  ensure(inRange(token.size, 1, MAX_TOKEN_SIZE), 'token-size-invalid', id);
  ensure(FOOTPRINT_OF[token.category] === token.size, 'token-category-invalid', id);
  ensure(
    isInteger(token.x) &&
      isInteger(token.y) &&
      token.x >= 0 &&
      token.y >= 0 &&
      token.x + token.size <= width &&
      token.y + token.size <= height,
    'token-outside',
    id,
  );
  ensure(
    inRange(lengthOf(token.label), 1, MAX_LABEL_LENGTH) && token.label.trim() !== '',
    'token-label-invalid',
    id,
  );
  ensure(isCleanText(token.label), 'text-invalid', id);
  ensure(TOKEN_SIDES.includes(token.side), 'token-side-invalid', id);
  ensure(typeof token.hidden === 'boolean', 'token-hidden-invalid', id);
  ensure(token.monsterId === null || isId(token.monsterId), 'token-monster-invalid', id);
  ensure(token.ownerId === null || isId(token.ownerId), 'token-owner-invalid', id);
}

const PROP_REASON = {
  unknown: 'prop-unknown',
  out_of_bounds: 'prop-outside',
  overlap: 'prop-overlap',
} as const;

function assertProp(
  prop: PlacedProp,
  size: { width: number; height: number },
  taken: Set<number>,
): void {
  const { id } = prop;
  ensure(PROP_ROTATIONS.includes(prop.rotation), 'prop-rotation-invalid', id);
  const problem = propProblem(prop, size, taken);
  if (problem) throw new GridMapError(PROP_REASON[problem], id);
  for (const { x, y } of propCells(prop)) taken.add(y * size.width + x);
}

export function assertGridMap(map: GridMap): void {
  const { width, height } = map;
  ensure(inRange(width, MIN_SIDE, MAX_SIDE), 'width-out-of-range', String(width));
  ensure(inRange(height, MIN_SIDE, MAX_SIDE), 'height-out-of-range', String(height));
  ensure(map.cellFeet === CELL_FEET, 'cell-feet-invalid', String(map.cellFeet));

  const { cellPx, offsetX, offsetY } = map.grid;
  ensure(inRange(cellPx, MIN_CELL_PX, MAX_CELL_PX), 'grid-cell-size-invalid', String(cellPx));
  ensure(inRange(offsetX, 0, cellPx - 1), 'grid-offset-invalid', 'x');
  ensure(inRange(offsetY, 0, cellPx - 1), 'grid-offset-invalid', 'y');

  ensure(
    map.edges.horizontal.length === horizontalCount(width, height),
    'edges-size-mismatch',
    'horizontal',
  );
  ensure(
    map.edges.vertical.length === verticalCount(width, height),
    'edges-size-mismatch',
    'vertical',
  );
  ensure(map.terrain.length === width * height, 'terrain-size-mismatch', 'terrain');
  ensure(map.floor.length === width * height, 'floor-size-mismatch', 'floor');
  ensure(map.diagonals.length === width * height, 'diagonals-size-mismatch', 'diagonals');
  map.diagonals.forEach((diagonal, index) => {
    ensure(DIAGONALS.includes(diagonal), 'diagonal-invalid', String(index));
  });

  const zoneIds = new Set<string>();
  for (const zone of map.zones) {
    ensure(isId(zone.id), 'zone-id-invalid', zone.id);
    ensure(!zoneIds.has(zone.id), 'zone-id-duplicate', zone.id);
    zoneIds.add(zone.id);
    assertZone(zone, width * height);
  }

  const tokenIds = new Set<string>();
  const occupied = new Set<string>();
  for (const token of map.tokens) {
    ensure(isId(token.id), 'token-id-invalid', token.id);
    ensure(!tokenIds.has(token.id), 'token-id-duplicate', token.id);
    tokenIds.add(token.id);
    assertToken(token, width, height);
    for (const { x, y } of footprintCells(token)) {
      ensure(!occupied.has(`${x},${y}`), 'token-overlap', token.id);
      occupied.add(`${x},${y}`);
    }
  }

  const props = map.props ?? [];
  ensure(props.length <= MAX_PROPS, 'props-too-many', String(props.length));
  const propIds = new Set<string>();
  const covered = new Set<number>();
  for (const prop of props) {
    ensure(isId(prop.id), 'prop-id-invalid', prop.id);
    ensure(!propIds.has(prop.id), 'prop-id-duplicate', prop.id);
    propIds.add(prop.id);
    assertProp(prop, map, covered);
  }

  const lightIds = new Set<string>();
  map.lights.forEach((light, index) => {
    const subject = String(index);
    ensure(isId(light.id), 'light-id-invalid', subject);
    ensure(!lightIds.has(light.id), 'light-id-duplicate', subject);
    lightIds.add(light.id);
    ensure(
      isInteger(light.x) &&
        isInteger(light.y) &&
        light.x >= 0 &&
        light.y >= 0 &&
        light.x < width &&
        light.y < height,
      'light-outside',
      subject,
    );
    ensure(
      inRange(light.brightFeet, 0, MAX_LIGHT_FEET) &&
        inRange(light.dimFeet, 0, MAX_LIGHT_FEET) &&
        light.brightFeet + light.dimFeet > 0,
      'light-radius-invalid',
      subject,
    );
    ensure(COLOR.test(light.color), 'light-color-invalid', subject);
    ensure(light.tokenId === null || tokenIds.has(light.tokenId), 'light-token-unknown', subject);
  });

  const ambienceIds = new Set<string>();
  const taken = AMBIENCE_KINDS.map(() => new Set<number>());
  for (const layer of map.ambience) {
    ensure(isId(layer.id), 'ambience-id-invalid', layer.id);
    ensure(!ambienceIds.has(layer.id), 'ambience-id-duplicate', layer.id);
    ambienceIds.add(layer.id);
    assertAmbience(layer, width * height, taken);
  }

  ensure(
    map.background === null || ASSET_ID.test(map.background.assetId),
    'background-invalid',
    'background',
  );
  ensure(typeof map.fog === 'boolean', 'fog-invalid', 'fog');
}
