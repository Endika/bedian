import { withBase } from '../../application/navigation/paths';

export function NotFound() {
  return (
    <>
      <h1>No encontrado</h1>
      <p>
        Esta sala no aparece en ningún mapa. <a href={withBase('/')}>Volver a Inicio</a>
      </p>
    </>
  );
}
