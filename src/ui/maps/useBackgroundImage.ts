import { useEffect, useState } from 'preact/hooks';
import { assetUrl } from '../../application/assets/uploadImage';
import { useServices } from '../services/ServicesProvider';
import type { BackgroundLayer } from './drawContext';

export const BACKGROUND_UNREADABLE_MESSAGE =
  'No se ha podido abrir la imagen del fondo: puede que el fichero esté dañado o que se haya perdido.';

export type BackgroundState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; image: BackgroundLayer }
  | { status: 'failed'; message: string };

/**
 * The picture under the map: asks for a signed address, loads it and says where it stands. A new
 * `attempt` loads it again (the addresses last an hour, and a failure may have been the connection).
 */
export function useBackgroundImage(assetId: string | null, attempt: number): BackgroundState {
  const { assets } = useServices();
  const [state, setState] = useState<BackgroundState>({ status: 'none' });
  useEffect(() => {
    if (assetId === null) {
      setState({ status: 'none' });
      return;
    }
    let current = true;
    setState({ status: 'loading' });
    const settle = (next: BackgroundState) => {
      if (current) setState(next);
    };
    const failed = (message: string): BackgroundState => ({ status: 'failed', message });
    assetUrl(assets, assetId).then((outcome) => {
      if (!current) return;
      if (!outcome.ok) {
        settle(failed(outcome.message));
        return;
      }
      const picture = new Image();
      picture.onload = () =>
        settle({
          status: 'ready',
          image: { source: picture, width: picture.naturalWidth, height: picture.naturalHeight },
        });
      picture.onerror = () => settle(failed(BACKGROUND_UNREADABLE_MESSAGE));
      picture.src = outcome.url;
    });
    return () => {
      current = false;
    };
  }, [assets, assetId, attempt]);
  return state;
}
