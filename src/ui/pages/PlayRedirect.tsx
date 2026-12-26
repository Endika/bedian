import { useEffect } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { withBase } from '../../application/navigation/paths';

/** So that old links to the play page still land on the table. */
export function PlayRedirect() {
  const { id } = useRoute().params as { id: string };
  const { route } = useLocation();
  useEffect(() => {
    route(withBase(`/campanas/${id}/mesa`), true);
  }, [id]);
  return null;
}
