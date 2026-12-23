import { rotateProp } from '../../../application/board/editor/commands/props';
import { propRulesText, propSizeText } from '../../../application/board/editor/propPicker';
import { type PropDefinition, propById } from '../../../domain/board/propCatalog';
import { propsOf, turnedSize } from '../../../domain/board/props';
import { Notice, placeText } from './fields';
import { type FormProps, useEdits } from './useEdits';

export function PropForm(props: FormProps) {
  const { map, id } = props;
  const { notice, put } = useEdits(
    props,
    'Girado no cabe: se saldría del plano o pisaría otro objeto.',
  );
  const prop = propsOf(map).find((placed) => placed.id === id);
  if (!prop) return null;
  const definition = propById(prop.propId) as PropDefinition;
  const { width, height } = turnedSize(definition, prop.rotation);
  return (
    <>
      <p class="tool-hint">
        <strong>{definition.name}</strong>, {propSizeText({ width, height })}, girado{' '}
        {prop.rotation}
        °.
      </p>
      <p class="tool-hint">{propRulesText(definition)}</p>
      <button type="button" class="tool" onClick={() => put(rotateProp(map, id), true)}>
        Girar
      </button>
      <Notice text={notice} />
      <p class="tool-hint">{placeText(prop.x, prop.y)}. Arrástralo con la herramienta Elegir.</p>
    </>
  );
}
