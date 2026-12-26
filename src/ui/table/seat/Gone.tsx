import { withBase } from '../../../application/navigation/paths';

export const Gone = () => (
  <div class="panel" role="alert">
    <p>
      Ya no te sientas a esta mesa: la partida se ha borrado, has salido de ella o te han quitado la
      plaza. Para volver, necesitarás una invitación nueva.
    </p>
    <p>
      <a href={withBase('/campanas')}>Volver a tus campañas</a>
    </p>
  </div>
);
