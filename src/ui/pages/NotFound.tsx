import { withBase } from '../../application/navigation/paths';
import { PageHeader } from '../layout/PageHeader';

export function NotFound() {
  return (
    <div class="page-narrow page-center">
      <PageHeader title="No encontrado" />
      <p>
        Esta sala no aparece en ningún mapa. <a href={withBase('/')}>Volver a Inicio</a>
      </p>
    </div>
  );
}
