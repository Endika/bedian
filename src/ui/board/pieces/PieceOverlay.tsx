import type { Size, View } from '../../../application/board/editor/viewport';
import type { BarMark } from '../../../application/board/table/barMarks';
import type { ConditionMark } from '../../../application/board/table/conditionMarks';
import { edgeSegment } from '../../../application/board/table/edgeSegment';
import type { HpMark } from '../../../application/board/table/hitPointBars';
import type { NearDoor } from '../../../application/board/table/nearDoors';
import type { Placing } from '../../../application/board/table/placement';
import type { Cell } from '../../../domain/board/edges';
import { FOOTPRINT_OF } from '../../../domain/board/GridMap';
import type { DistanceUnit } from '../../../domain/campaign/distanceUnit';
import type { Carry, Sent } from '../useTableControl';
import { AreaDrawing, type AreaMarks, RouteDrawing, type RouteMarks } from './Drawings';
import { footprint, grown, type Mark, place } from './geometry';
import { CarryMark, Ghost } from './Moving';
import { BarStack, ConditionBadges, HpBar, ScriptMark } from './TokenMarks';

/** How far the ring of a turn stands from the token. */
const RING_GAP = 3;

type Props = {
  view: View;
  screen: Size;
  unit: DistanceUnit;
  mapWidth: number;
  selected: { x: number; y: number; size: number } | null;
  /** The creatures whose turn it is in a combat, as far as the person sees them. */
  inTurn: readonly (Mark & { id: string })[];
  doors: readonly NearDoor[];
  carry: Carry | null;
  sent: Sent | null;
  placing: Placing | null;
  /** The background characters that carry a script: only the game master is shown them, as a hint. */
  scripted: readonly (Mark & { id: string })[];
  /** The tokens that are not what they seem to the group, which only the game master is shown. */
  secrets: readonly (Mark & { id: string; kind: string })[];
  /** The tokens chosen for a copy or a cut. */
  chosen: readonly (Mark & { id: string })[];
  /** The box being drawn to choose tokens, in screen pixels. */
  marquee: { x: number; y: number; width: number; height: number } | null;
  /** Where the tokens being pasted would land, and which of them are not where the formation has them. */
  landing: readonly (Mark & { moved: boolean })[];
  /** The fog brush: the cells marked by the stroke and those it would paint where it is. */
  fog: {
    mode: 'cover' | 'reveal';
    marked: readonly Cell[];
    under: readonly Cell[];
  };
  /** The route being marked for a patrol: its points in order, the cell of the keyboard cursor and the size of the patrol. */
  route: RouteMarks | null;
  /** The area being placed for a saving throw: the cells it would cover, the cell of the cursor and the one it starts on. */
  area: AreaMarks | null;
  /** The hit points to show, as far as the person may read them. */
  hp: readonly HpMark[];
  bars: readonly BarMark[];
  /** The conditions and the exhaustion to show, as far as the person may read them. */
  conditions: readonly ConditionMark[];
};

/**
 * What is drawn over the map while pieces are handled: the token in hand with its route and cost, the
 * one waiting for the server's answer, the one chosen, and the doors that it stands against.
 */
export function PieceOverlay({
  view,
  screen,
  unit,
  mapWidth,
  selected,
  inTurn,
  doors,
  carry,
  sent,
  placing,
  scripted,
  secrets,
  chosen,
  marquee,
  landing,
  fog,
  route,
  area,
  hp,
  bars,
  conditions,
}: Props) {
  return (
    <svg class="piece-overlay" aria-hidden="true">
      {doors.map(({ edge }) => {
        const name = `${edge.axis}-${edge.index}`;
        const { x1, y1, x2, y2 } = edgeSegment(mapWidth, edge);
        const from = place(view, x1, y1);
        const to = place(view, x2, y2);
        return (
          <line
            key={name}
            data-edge={name}
            class="piece-door"
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
          />
        );
      })}
      {scripted.map((mark) => (
        <ScriptMark key={mark.id} view={view} at={mark} />
      ))}
      {hp.map((mark) => (
        <HpBar key={mark.id} view={view} mark={mark} />
      ))}
      {bars.map((mark) => (
        <BarStack key={mark.id} view={view} mark={mark} />
      ))}
      {conditions.map((mark) => (
        <ConditionBadges key={mark.id} view={view} mark={mark} />
      ))}
      {secrets.map((mark) => (
        <rect
          key={mark.id}
          class="piece-secret"
          data-kind={mark.kind}
          {...footprint(view, mark, mark.size)}
        />
      ))}
      {chosen.map((mark) => (
        <rect key={mark.id} class="piece-chosen" {...footprint(view, mark, mark.size)} />
      ))}
      {inTurn.map((mark) => (
        <g key={mark.id} class="piece-turn" data-turn={mark.id}>
          <rect class="piece-turn-halo" {...grown(view, mark, mark.size, RING_GAP)} />
          <rect class="piece-turn-ring" {...grown(view, mark, mark.size, 1)} />
        </g>
      ))}
      {selected ? (
        <rect class="piece-selected" {...footprint(view, selected, selected.size)} />
      ) : null}
      {carry ? <CarryMark view={view} screen={screen} carry={carry} unit={unit} /> : null}
      {sent ? <Ghost view={view} sent={sent} /> : null}
      {landing.map((mark, index) => (
        <rect
          // The marks have no identity but their place in the formation.
          key={index}
          class="piece-pasting"
          data-moved={mark.moved ? 'true' : undefined}
          {...footprint(view, mark, mark.size)}
        />
      ))}
      {fog.marked.map((cell) => (
        <rect
          key={`m${cell.x},${cell.y}`}
          class="piece-fog-marked"
          data-mode={fog.mode}
          {...footprint(view, cell, 1)}
        />
      ))}
      {fog.under.map((cell) => (
        <rect
          key={`u${cell.x},${cell.y}`}
          class="piece-fog-under"
          data-mode={fog.mode}
          {...footprint(view, cell, 1)}
        />
      ))}
      {route ? <RouteDrawing view={view} route={route} /> : null}
      {area ? <AreaDrawing view={view} area={area} /> : null}
      {marquee ? <rect class="piece-marquee" {...marquee} /> : null}
      {placing ? (
        <rect
          class="piece-placing"
          {...footprint(view, placing.cell, FOOTPRINT_OF[placing.piece.category])}
        />
      ) : null}
    </svg>
  );
}
