import { placementProblem, updateToken } from '../../../application/board/editor/EditorCommand';
import { CATEGORY_LABELS, SIDE_LABELS } from '../../../application/board/editor/entities';
import { placementMessage } from '../../../application/board/editor/tools';
import {
  FOOTPRINT_OF,
  MAX_LABEL_LENGTH,
  SIZE_CATEGORIES,
  type SizeCategory,
  TOKEN_SIDES,
  type TokenSide,
} from '../../../domain/board/GridMap';
import { SIDE_COLOURS } from '../drawEntities';
import { cssColour } from '../palette';
import { CheckField, Notice, placeText, Segmented, TextField } from './fields';
import { differs, type FormProps, type Refusal, useEdits } from './useEdits';

/** The token as the plan shows it, in small: its body, its initial and the ring of its side. */
function TokenPreview({
  label,
  side,
  hidden,
}: {
  label: string;
  side: TokenSide;
  hidden: boolean;
}) {
  const style = {
    '--preview-ring': cssColour(SIDE_COLOURS[side]),
    '--preview-body': cssColour('tokenBody'),
    '--preview-text': cssColour('tokenText'),
    '--preview-edge': cssColour('tokenEdge'),
  };
  return (
    <div
      class="token-preview"
      aria-hidden="true"
      style={style}
      data-side={side}
      data-hidden={hidden ? 'true' : undefined}
    >
      {([...label][0] as string).toUpperCase()}
    </div>
  );
}

export function TokenForm(props: FormProps) {
  const { map, id } = props;
  const { notice, put, refuse } = useEdits(props, 'La ficha no se queda así y sigue como estaba.');
  const token = map.tokens.find((t) => t.id === id);
  if (!token) return null;
  const apply = (patch: Parameters<typeof updateToken>[2]): Refusal =>
    put(updateToken(map, id, patch), differs(token, patch));
  const resize = (category: SizeCategory): Refusal => {
    const problem = placementProblem(map, token, FOOTPRINT_OF[category], id);
    return problem ? refuse(placementMessage(problem)) : apply({ category });
  };
  const sides = token.side === 'party' ? TOKEN_SIDES : TOKEN_SIDES.filter((s) => s !== 'party');
  return (
    <>
      <TokenPreview label={token.label} side={token.side} hidden={token.hidden} />
      <TextField
        label="Nombre"
        value={token.label}
        max={MAX_LABEL_LENGTH}
        onCommit={(label) => apply({ label })}
      />
      <Segmented<TokenSide>
        label="Bando"
        value={token.side}
        options={sides.map((side) => ({ value: side, label: SIDE_LABELS[side] }))}
        onCommit={(side) => apply({ side })}
      />
      <Segmented<SizeCategory>
        label="Tamaño"
        value={token.category}
        options={SIZE_CATEGORIES.map((category) => ({
          value: category,
          label: CATEGORY_LABELS[category],
          detail: `${FOOTPRINT_OF[category]}×${FOOTPRINT_OF[category]}`,
        }))}
        onCommit={resize}
      />
      <CheckField
        label="Oculta para el grupo"
        checked={token.hidden}
        onCommit={(hidden) => apply({ hidden })}
      />
      <Notice text={notice} />
      <p class="tool-hint">{placeText(token.x, token.y)}. Arrástrala con la herramienta Elegir.</p>
    </>
  );
}
