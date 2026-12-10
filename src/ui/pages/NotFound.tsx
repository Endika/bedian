import { withBase } from '../../application/navigation/paths';

export function NotFound() {
  return (
    <>
      <h1>No encontrado</h1>
      <p>
        Esta página no existe. <a href={withBase('/')}>Volver a Inicio</a>
      </p>
    </>
  );
}
