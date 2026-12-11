import { withBase } from '../../../application/navigation/paths';
import { PageHeader } from '../../layout/PageHeader';

/** What `/personajes/:id` shows until the sheet of the character exists. */
export function CharacterSaved() {
  return (
    <div class="page-narrow">
      <PageHeader title="Personaje guardado" />
      <p class="panel" role="status">
        Tu personaje ya está a salvo en el archivo. La ficha completa llegará pronto.
      </p>
      <p class="page-center">
        <a class="cta" href={withBase('/personajes/nuevo')}>
          Crear otro personaje
        </a>
      </p>
    </div>
  );
}
