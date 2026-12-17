import { useEffect } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { withBase } from '../../application/navigation/paths';

/** The old play page is the table now: a link to it, kept by someone, lands there. */
export function PlayRedirect() {
  const { id } = useRoute().params as { id: string };
  const { route } = useLocation();
  useEffect(() => {
    route(withBase(`/campanas/${id}/mesa`), true);
  }, [id]);
  return null;
}
